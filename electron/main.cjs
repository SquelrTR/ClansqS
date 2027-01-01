const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const https = require('https');
const { execFile, spawn } = require('child_process');

let mainWindow = null;

function resolvePowerShellExe() {
  const candidates = [
    path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    path.join(process.env.SystemRoot || 'C:\\Windows', 'Sysnative', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PowerShell', '7', 'pwsh.exe'),
    'powershell.exe',
    'pwsh.exe',
  ];
  for (const candidate of candidates) {
    if (path.isAbsolute(candidate)) {
      if (fs.existsSync(candidate)) return candidate;
    } else {
      return candidate;
    }
  }
  return 'powershell.exe';
}

function resolveWingetExe() {
  const localApp = process.env.LOCALAPPDATA || '';
  const candidate = path.join(localApp, 'Microsoft', 'WindowsApps', 'winget.exe');
  if (localApp && fs.existsSync(candidate)) return candidate;
  return 'winget.exe';
}

function runCommandAsync(exe, args, timeoutMs = 120000) {
  return new Promise((resolve) => {
    execFile(
      exe,
      args,
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, LANG: 'en_US.UTF-8' },
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error && typeof error.code === 'number' ? error.code : error ? 1 : 0,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || (error ? error.message : '')).trim(),
        });
      }
    );
  });
}

function compareSemver(a, b) {
  const cleanA = String(a || '').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = String(b || '').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = cleanA[i] || 0;
    const vb = cleanB[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function fetchJsonHttps(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) return reject(new Error('Çok fazla yönlendirme.'));
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `KurulumPro/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 15000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return fetchJsonHttps(res.headers.location, redirectCount + 1).then(resolve, reject);
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 4 * 1024 * 1024) {
            req.destroy(new Error('Yanıt boyutu sınırı aşıldı.'));
          }
        });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`GitHub yanıtı: HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error('Geçersiz JSON yanıtı.'));
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Bağlantı zaman aşımına uğradı.')));
  });
}

function isAllowedUpdateHost(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'github.com' ||
      parsed.hostname.endsWith('.github.com') ||
      parsed.hostname === 'objects.githubusercontent.com' ||
      parsed.hostname.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function downloadFileWithProgress(url, destPath, onProgress, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 6) return reject(new Error('Çok fazla yönlendirme.'));
    if (!isAllowedUpdateHost(url)) {
      return reject(new Error('Güvenilmeyen indirme kaynağı reddedildi.'));
    }
    const req = https.get(
      url,
      {
        headers: { 'User-Agent': `KurulumPro/${app.getVersion()}` },
        timeout: 60000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return downloadFileWithProgress(res.headers.location, destPath, onProgress, redirectCount + 1).then(
            resolve,
            reject
          );
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`İndirme hatası: HTTP ${res.statusCode}`));
        }
        const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let received = 0;
        let lastPct = -1;
        const fileStream = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0) {
            const pct = Math.min(99, Math.round((received / total) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              onProgress({
                stage: 'downloading',
                percent: pct,
                receivedBytes: received,
                totalBytes: total,
              });
            }
          }
        });
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => {
            onProgress({
              stage: 'downloading',
              percent: 100,
              receivedBytes: received,
              totalBytes: total || received,
            });
            resolve(destPath);
          });
        });
        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
    req.on('timeout', () => {
      req.destroy(new Error('İndirme zaman aşımına uğradı.'));
    });
  });
}

function parseWingetUpgradeTable(rawStdout) {
  const lines = String(rawStdout || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\r/g, ''));

  const sepIdx = lines.findIndex((l) => /^-{10,}$/.test(l.trim()));
  if (sepIdx <= 0) return [];

  const header = lines[sepIdx - 1];
  const cols = [];
  const colRegex = /\S+(?:\s\S+)*/g;
  let match;
  while ((match = colRegex.exec(header)) !== null) {
    cols.push({ label: match[0], start: match.index });
  }
  if (cols.length < 4) return [];

  const items = [];
  for (let i = sepIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    // Stop at summary lines such as "4 upgrades available."
    if (cols[1].start >= line.length) break;

    const getSlice = (idx) => {
      const start = cols[idx].start;
      const end = idx + 1 < cols.length ? cols[idx + 1].start : line.length;
      if (start >= line.length) return '';
      return line.slice(start, Math.min(end, line.length)).trim();
    };

    const name = getSlice(0);
    const id = getSlice(1);
    const currentVersion = getSlice(2);
    const availableVersion = getSlice(3);
    const source = cols.length >= 5 ? getSlice(4) : 'winget';

    if (!id || !/^[A-Za-z0-9._+-]+$/.test(id)) continue;
    if (!availableVersion) continue;

    items.push({
      name: name || id,
      id,
      currentVersion: currentVersion || 'Bilinmiyor',
      availableVersion,
      source: source || 'winget',
    });
  }
  return items;
}

function createWindow() {
  const isWin = process.platform === 'win32';
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#000000',
    show: false,
    autoHideMenuBar: true,
    title: 'Kurulum Pro',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    ...(isWin
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: '#0b0b0d',
            symbolColor: '#f5f5f7',
            height: 36,
          },
        }
      : { titleBarStyle: 'hiddenInset' }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // External links always open safely in user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

// Single-instance lock so launching Setup / shortcut focuses existing window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC: App Version
ipcMain.handle('kp:get-app-version', async () => app.getVersion());

// IPC: Open official external website safely
ipcMain.handle('kp:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Geçersiz bağlantı.' };
  }
  await shell.openExternal(url);
  return { ok: true };
});

// IPC: Real Windows / OS System Specifications
ipcMain.handle('kp:get-system-specs', async () => {
  const cpus = os.cpus();
  const base = {
    hostname: os.hostname(),
    platform: process.platform,
    arch: os.arch(),
    osRelease: os.release(),
    osVersion: typeof os.version === 'function' ? os.version() : os.type(),
    cpuModel: cpus[0]?.model?.trim() || 'Bilinmiyor',
    cpuThreads: cpus.length,
    totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(1)),
    uptimeHours: Number((os.uptime() / 3600).toFixed(1)),
    gpuName: null,
    motherboard: null,
    biosVersion: null,
    disks: [],
  };

  if (process.platform === 'win32') {
    const psExe = resolvePowerShellExe();
    const psQuery = `
      $gpu = (Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty Name);
      $board = Get-CimInstance Win32_BaseBoard | Select-Object -First 1;
      $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1;
      $disks = @(Get-PhysicalDisk -ErrorAction SilentlyContinue | Select-Object FriendlyName, MediaType, HealthStatus, @{n='SizeGB';e={[math]::Round($_.Size/1GB,0)}});
      @{
        gpuName = $gpu;
        motherboard = if ($board) { ($board.Manufacturer + ' ' + $board.Product).Trim() } else { $null };
        biosVersion = if ($bios) { $bios.SMBIOSBIOSVersion } else { $null };
        disks = $disks;
      } | ConvertTo-Json -Depth 3 -Compress
    `;
    const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', psQuery], 15000);
    if (res.ok && res.stdout) {
      try {
        const parsed = JSON.parse(res.stdout);
        base.gpuName = parsed.gpuName || null;
        base.motherboard = parsed.motherboard || null;
        base.biosVersion = parsed.biosVersion || null;
        base.disks = Array.isArray(parsed.disks) ? parsed.disks : [];
      } catch {
        // Keep base specs if CIM output parsing fails
      }
    }
  }
  return base;
});

// IPC: Direct Winget install inside the app
ipcMain.handle('kp:install-winget', async (_event, wingetId) => {
  if (typeof wingetId !== 'string' || !/^[A-Za-z0-9._+-]+$/.test(wingetId)) {
    return { ok: false, code: 1, stdout: '', stderr: 'Geçersiz Winget paket kimliği.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, code: 1, stdout: '', stderr: 'Winget yalnızca Windows üzerinde çalışır.' };
  }
  const wingetExe = resolveWingetExe();
  return runCommandAsync(
    wingetExe,
    [
      'install',
      '--id',
      wingetId,
      '--exact',
      '--silent',
      '--accept-package-agreements',
      '--accept-source-agreements',
    ],
    300000
  );
});

// IPC: Check outdated apps via Winget
ipcMain.handle('kp:check-winget-updates', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Winget yalnızca Windows üzerinde çalışır.', items: [] };
  }
  const wingetExe = resolveWingetExe();
  const res = await runCommandAsync(
    wingetExe,
    ['upgrade', '--include-unknown', '--accept-source-agreements', '--disable-interactivity'],
    90000
  );
  const items = parseWingetUpgradeTable(res.stdout);
  if (!res.ok && items.length === 0) {
    return {
      ok: false,
      error: res.stderr || res.stdout || 'Winget çalıştırılamadı.',
      items: [],
      rawOutput: res.stdout,
    };
  }
  return { ok: true, items, rawOutput: res.stdout };
});

// IPC: Upgrade a single Winget package
ipcMain.handle('kp:upgrade-winget', async (_event, wingetId) => {
  if (typeof wingetId !== 'string' || !/^[A-Za-z0-9._+-]+$/.test(wingetId)) {
    return { ok: false, code: 1, stdout: '', stderr: 'Geçersiz Winget paket kimliği.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, code: 1, stdout: '', stderr: 'Winget yalnızca Windows üzerinde çalışır.' };
  }
  const wingetExe = resolveWingetExe();
  return runCommandAsync(
    wingetExe,
    [
      'upgrade',
      '--id',
      wingetId,
      '--exact',
      '--silent',
      '--accept-package-agreements',
      '--accept-source-agreements',
    ],
    300000
  );
});

// IPC: Upgrade all outdated Winget packages
ipcMain.handle('kp:upgrade-all-winget', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, code: 1, stdout: '', stderr: 'Winget yalnızca Windows üzerinde çalışır.' };
  }
  const wingetExe = resolveWingetExe();
  return runCommandAsync(
    wingetExe,
    [
      'upgrade',
      '--all',
      '--silent',
      '--accept-package-agreements',
      '--accept-source-agreements',
    ],
    600000
  );
});

// IPC: Live CPU, RAM & logical drive space monitor
function sampleCpuUsageMs(delayMs = 220) {
  return new Promise((resolve) => {
    const start = os.cpus().map((c) => c.times);
    setTimeout(() => {
      const end = os.cpus().map((c) => c.times);
      let idleDiff = 0;
      let totalDiff = 0;
      for (let i = 0; i < Math.min(start.length, end.length); i += 1) {
        const sTotal = start[i].user + start[i].nice + start[i].sys + start[i].idle + start[i].irq;
        const eTotal = end[i].user + end[i].nice + end[i].sys + end[i].idle + end[i].irq;
        idleDiff += end[i].idle - start[i].idle;
        totalDiff += eTotal - sTotal;
      }
      const pct = totalDiff > 0 ? Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100))) : 0;
      resolve(pct);
    }, delayMs);
  });
}

ipcMain.handle('kp:get-live-metrics', async () => {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const cpuPercent = await sampleCpuUsageMs(200);
  const drives = [];

  if (process.platform === 'win32') {
    const psExe = resolvePowerShellExe();
    const q = `@(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, VolumeName, @{n='TotalGB';e={[math]::Round($_.Size/1GB,1)}}, @{n='FreeGB';e={[math]::Round($_.FreeSpace/1GB,1)}}) | ConvertTo-Json -Compress`;
    const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', q], 10000);
    if (res.ok && res.stdout) {
      try {
        const parsed = JSON.parse(res.stdout);
        const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const d of arr) {
          const totalGb = Number(d.TotalGB) || 0;
          const freeGb = Number(d.FreeGB) || 0;
          const usedGb = Number(Math.max(0, totalGb - freeGb).toFixed(1));
          if (totalGb > 0) {
            drives.push({
              letter: String(d.DeviceID || ''),
              label: String(d.VolumeName || ''),
              totalGb,
              freeGb,
              usedGb,
              usedPercent: Math.round((usedGb / totalGb) * 100),
            });
          }
        }
      } catch {
        // Ignore parse error
      }
    }
  }

  return {
    cpuPercent,
    totalRamGb: Number((totalBytes / 1024 ** 3).toFixed(1)),
    usedRamGb: Number((usedBytes / 1024 ** 3).toFixed(1)),
    ramPercent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0,
    uptimeHours: Number((os.uptime() / 3600).toFixed(1)),
    drives,
    timestamp: Date.now(),
  };
});

// IPC: List installed Winget package IDs to auto-mark catalog items
ipcMain.handle('kp:list-installed-winget', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Winget yalnızca Windows üzerinde çalışır.', ids: [] };
  }
  const wingetExe = resolveWingetExe();
  const res = await runCommandAsync(
    wingetExe,
    ['list', '--accept-source-agreements', '--disable-interactivity'],
    90000
  );
  const lines = String(res.stdout || '').split(/\r?\n/).map((l) => l.replace(/\r/g, ''));
  const sepIdx = lines.findIndex((l) => /^-{10,}$/.test(l.trim()));
  if (sepIdx <= 0) {
    return { ok: false, error: res.stderr || 'Yüklü paket listesi okunamadı.', ids: [] };
  }
  const header = lines[sepIdx - 1];
  const cols = [];
  const colRegex = /\S+(?:\s\S+)*/g;
  let match;
  while ((match = colRegex.exec(header)) !== null) {
    cols.push({ label: match[0], start: match.index });
  }
  if (cols.length < 2) {
    return { ok: false, error: 'Winget çıktısı ayrıştırılamadı.', ids: [] };
  }
  const ids = new Set();
  for (let i = sepIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || cols[1].start >= line.length) continue;
    const end = cols.length > 2 ? cols[2].start : line.length;
    const id = line.slice(cols[1].start, Math.min(end, line.length)).trim();
    if (id && /^[A-Za-z0-9._+-]+$/.test(id)) {
      ids.add(id.toLowerCase());
    }
  }
  return { ok: true, ids: Array.from(ids) };
});

// IPC: Read real Windows startup registry entries (active + safely disabled)
ipcMain.handle('kp:get-startup-items', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Başlangıç yöneticisi yalnızca Windows üzerinde çalışır.', items: [] };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    $items = @();
    $specs = @(
      @{ Path='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Scope='HKCU'; Enabled=$true },
      @{ Path='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Scope='HKLM'; Enabled=$true },
      @{ Path='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunDisabled_KurulumPro'; Scope='HKCU'; Enabled=$false },
      @{ Path='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunDisabled_KurulumPro'; Scope='HKLM'; Enabled=$false }
    );
    foreach ($s in $specs) {
      if (Test-Path -LiteralPath $s.Path) {
        $props = Get-ItemProperty -LiteralPath $s.Path;
        foreach ($p in $props.PSObject.Properties) {
          if ($p.Name -notlike 'PS*') {
            $items += [pscustomobject]@{
              name = [string]$p.Name;
              command = [string]$p.Value;
              scope = $s.Scope;
              enabled = $s.Enabled;
            };
          }
        }
      }
    }
    $items | ConvertTo-Json -Compress
  `;
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 15000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Başlangıç öğeleri okunamadı.', items: [] };
  }
  try {
    const parsed = res.stdout ? JSON.parse(res.stdout) : [];
    const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return { ok: true, items: arr };
  } catch {
    return { ok: true, items: [] };
  }
});

// IPC: Safely toggle a Windows startup item without deleting it
ipcMain.handle('kp:toggle-startup-item', async (_event, name, scope, enable) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  if (scope !== 'HKCU' && scope !== 'HKLM') {
    return { ok: false, error: 'Geçersiz kayıt konumu.' };
  }
  if (typeof name !== 'string' || !name.trim() || name.length > 200) {
    return { ok: false, error: 'Geçersiz öğe adı.' };
  }
  const psExe = resolvePowerShellExe();
  const basePath = `${scope}:\\Software\\Microsoft\\Windows\\CurrentVersion`;
  const srcSub = enable ? 'RunDisabled_KurulumPro' : 'Run';
  const dstSub = enable ? 'Run' : 'RunDisabled_KurulumPro';
  const ps = `
    $ErrorActionPreference = 'Stop';
    $src = $env:KP_SRC;
    $dst = $env:KP_DST;
    $nm = $env:KP_NAME;
    $val = (Get-ItemProperty -LiteralPath $src -Name $nm).$nm;
    if (-not (Test-Path -LiteralPath $dst)) { New-Item -Path $dst -Force | Out-Null };
    New-ItemProperty -LiteralPath $dst -Name $nm -Value $val -PropertyType String -Force | Out-Null;
    Remove-ItemProperty -LiteralPath $src -Name $nm -Force;
    Write-Output 'OK';
  `;
  return new Promise((resolve) => {
    execFile(
      psExe,
      ['-NoProfile', '-Command', ps],
      {
        windowsHide: true,
        timeout: 15000,
        env: {
          ...process.env,
          KP_SRC: `${basePath}\\${srcSub}`,
          KP_DST: `${basePath}\\${dstSub}`,
          KP_NAME: name,
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            error: String(stderr || error.message || 'İşlem başarısız oldu (Yönetici izni gerekebilir).').trim(),
          });
        } else {
          resolve({ ok: true, stdout: String(stdout || '').trim() });
        }
      }
    );
  });
});

// IPC: Check Kurulum Pro self-update from GitHub Releases
ipcMain.handle('kp:check-app-update', async (_event, repoSlug) => {
  const currentVersion = app.getVersion();
  const slug = String(repoSlug || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug)) {
    return {
      ok: false,
      currentVersion,
      error: 'Geçerli bir GitHub depo adı girin (örnek: kullanici/kurulum-pro).',
    };
  }
  try {
    const release = await fetchJsonHttps(`https://api.github.com/repos/${slug}/releases/latest`);
    const latestVersion = String(release.tag_name || '').replace(/^v/i, '').trim();
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const setupAsset =
      assets.find((a) => /setup.*\.exe$/i.test(String(a.name || ''))) ||
      assets.find((a) => /\.exe$/i.test(String(a.name || '')));
    const hasUpdate = Boolean(latestVersion) && compareSemver(latestVersion, currentVersion) > 0;
    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseName: release.name || release.tag_name || latestVersion,
      releaseNotes: String(release.body || '').trim(),
      publishedAt: release.published_at || '',
      htmlUrl: release.html_url || '',
      assetName: setupAsset?.name || '',
      assetSize: setupAsset?.size || 0,
      downloadUrl: setupAsset?.browser_download_url || '',
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      error: err && err.message ? err.message : 'Güncelleme kontrolü başarısız oldu.',
    };
  }
});

// IPC: Download Setup EXE from GitHub Releases and launch installer
ipcMain.handle('kp:download-and-install-update', async (event, downloadUrl, fileName) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Otomatik kurulum yalnızca Windows üzerinde çalışır.' };
  }
  if (!isAllowedUpdateHost(downloadUrl)) {
    return { ok: false, error: 'Geçersiz güncelleme bağlantısı.' };
  }
  const safeName = path.basename(String(fileName || 'Kurulum-Pro-Setup.exe')).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!safeName.toLowerCase().endsWith('.exe')) {
    return { ok: false, error: 'İndirilen dosya bir Windows kurulum dosyası (.exe) değil.' };
  }
  const destPath = path.join(os.tmpdir(), safeName);
  const sendProgress = (payload) => {
    try {
      event.sender.send('kp:update-progress', payload);
    } catch {
      // Ignore if window closed
    }
  };

  try {
    await downloadFileWithProgress(downloadUrl, destPath, sendProgress);
    sendProgress({ stage: 'verifying', percent: 100, receivedBytes: 0, totalBytes: 0 });
    const stat = fs.statSync(destPath);
    if (stat.size < 1024 * 100) {
      fs.unlink(destPath, () => {});
      throw new Error('İndirilen güncelleme dosyası eksik veya bozuk görünüyor.');
    }
    sendProgress({ stage: 'launching', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
    const child = spawn(destPath, [], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    setTimeout(() => {
      app.quit();
    }, 900);
    return { ok: true };
  } catch (err) {
    sendProgress({
      stage: 'error',
      percent: 0,
      receivedBytes: 0,
      totalBytes: 0,
      message: err && err.message ? err.message : 'Güncelleme indirilemedi.',
    });
    return { ok: false, error: err && err.message ? err.message : 'Güncelleme indirilemedi.' };
  }
});

// IPC: Execute transparent PowerShell command (cleanup, DNS, optimization)
ipcMain.handle('kp:run-powershell', async (_event, command) => {
  if (typeof command !== 'string' || !command.trim()) {
    return { ok: false, code: 1, stdout: '', stderr: 'Komut boş.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, code: 1, stdout: '', stderr: 'PowerShell yalnızca Windows üzerinde çalışır.' };
  }
  const psExe = resolvePowerShellExe();
  return runCommandAsync(
    psExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command],
    180000
  );
});

// IPC: Native Windows Folder Picker & Fast Recursive Disk Scan
ipcMain.handle('kp:pick-and-scan-folder', async () => {
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Analiz edilecek klasörü seçin',
    properties: ['openDirectory'],
  });
  if (picked.canceled || !picked.filePaths[0]) return null;

  const root = picked.filePaths[0];
  const entries = [];
  const extMap = new Map();
  const sigMap = new Map();
  let totalSize = 0;
  let totalFiles = 0;

  function walk(dir, depth) {
    if (depth > 8 || totalFiles >= 25000) return;
    let list;
    try {
      list = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of list) {
      if (totalFiles >= 25000) break;
      const fullPath = path.join(dir, dirent.name);
      if (dirent.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (dirent.isFile()) {
        try {
          const st = fs.statSync(fullPath);
          const rel = path.relative(root, fullPath);
          const ext = path.extname(dirent.name).toLowerCase() || 'uzantısız';
          totalFiles += 1;
          totalSize += st.size;
          entries.push({ name: dirent.name, path: rel, size: st.size, extension: ext, lastModified: st.mtimeMs });
          const prev = extMap.get(ext) || { size: 0, count: 0 };
          extMap.set(ext, { size: prev.size + st.size, count: prev.count + 1 });
          if (st.size >= 1024) {
            const sig = `${dirent.name.toLowerCase()}::${st.size}`;
            const p = sigMap.get(sig);
            if (p) p.paths.push(rel);
            else sigMap.set(sig, { name: dirent.name, size: st.size, paths: [rel] });
          }
        } catch {
          // Ignore unreadable/locked system files
        }
      }
    }
  }

  walk(root, 0);

  return {
    folderName: path.basename(root) || root,
    totalFiles,
    totalSize,
    largestFiles: entries.sort((a, b) => b.size - a.size).slice(0, 12),
    extensionBreakdown: [...extMap.entries()]
      .map(([ext, data]) => ({ ext, size: data.size, count: data.count }))
      .sort((a, b) => b.size - a.size)
      .slice(0, 8),
    duplicateGroups: [...sigMap.entries()]
      .filter(([, g]) => g.paths.length > 1)
      .map(([signature, g]) => ({
        signature,
        name: g.name,
        count: g.paths.length,
        wastedSize: g.size * (g.paths.length - 1),
        paths: g.paths,
      }))
      .sort((a, b) => b.wastedSize - a.wastedSize)
      .slice(0, 10),
    scannedAt: Date.now(),
  };
});

// ============================================================
// v1.3.0 IPC HANDLERS
// ============================================================

function measureFolderStats(dirPath, maxFiles = 20000) {
  let bytes = 0;
  let files = 0;
  if (!dirPath || !fs.existsSync(dirPath)) return { bytes: 0, files: 0, exists: false };

  function walk(cur, depth) {
    if (depth > 6 || files >= maxFiles) return;
    let items;
    try {
      items = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of items) {
      if (files >= maxFiles) break;
      const full = path.join(cur, d.name);
      if (d.isDirectory()) {
        walk(full, depth + 1);
      } else if (d.isFile()) {
        try {
          bytes += fs.statSync(full).size;
          files += 1;
        } catch {
          // locked file
        }
      }
    }
  }
  walk(dirPath, 0);
  return { bytes, files, exists: true };
}

function getCleanupTargetDefinitions() {
  const localApp = process.env.LOCALAPPDATA || '';
  const winDir = process.env.SystemRoot || 'C:\\Windows';
  const tempDir = os.tmpdir();

  const browserCacheDirs = [
    path.join(localApp, 'Google', 'Chrome', 'User Data', 'Default', 'Cache'),
    path.join(localApp, 'Google', 'Chrome', 'User Data', 'Default', 'Code Cache'),
    path.join(localApp, 'Microsoft', 'Edge', 'User Data', 'Default', 'Cache'),
    path.join(localApp, 'Microsoft', 'Edge', 'User Data', 'Default', 'Code Cache'),
    path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'Cache'),
  ];

  return [
    {
      id: 'user-temp',
      name: 'Kullanıcı Geçici Dosyaları (%TEMP%)',
      description: 'Uygulamaların oluşturduğu geçici kurulum ve çalışma dosyaları.',
      paths: [tempDir],
      requiresAdmin: false,
      type: 'dir',
    },
    {
      id: 'win-temp',
      name: 'Windows Geçici Dosyaları',
      description: 'C:\\Windows\\Temp altındaki sistem geçici dosyaları.',
      paths: [path.join(winDir, 'Temp')],
      requiresAdmin: true,
      type: 'dir',
    },
    {
      id: 'prefetch',
      name: 'Windows Prefetch Önbelleği',
      description: 'Eski uygulama önyükleme iz dosyaları.',
      paths: [path.join(winDir, 'Prefetch')],
      requiresAdmin: true,
      type: 'dir',
    },
    {
      id: 'd3d-cache',
      name: 'DirectX Gölgelendirici Önbelleği',
      description: 'Eski ekran kartı sürücülerinden kalan shader önbelleği.',
      paths: [path.join(localApp, 'D3DSCache')],
      requiresAdmin: false,
      type: 'dir',
    },
    {
      id: 'win-update-cache',
      name: 'Windows Update İndirme Önbelleği',
      description: 'Kurulumu tamamlanmış eski güncelleme paketleri (SoftwareDistribution\\Download).',
      paths: [path.join(winDir, 'SoftwareDistribution', 'Download')],
      requiresAdmin: true,
      type: 'winupdate',
    },
    {
      id: 'browser-cache',
      name: 'Tarayıcı Önbellekleri (Chrome / Edge / Brave)',
      description: 'Açık tarayıcıları kapatarak daha fazla önbellek temizleyebilirsiniz.',
      paths: browserCacheDirs,
      requiresAdmin: false,
      type: 'dir',
    },
    {
      id: 'recycle-bin',
      name: 'Geri Dönüşüm Kutusu',
      description: 'Tüm sürücülerdeki silinmiş öğeler.',
      paths: [],
      requiresAdmin: false,
      type: 'recycle',
    },
  ];
}

function emptyDirectoryContents(dirPath) {
  let deleted = 0;
  let skipped = 0;
  if (!dirPath || !fs.existsSync(dirPath)) return { deleted, skipped };
  let items;
  try {
    items = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return { deleted, skipped: 1 };
  }
  for (const d of items) {
    const full = path.join(dirPath, d.name);
    try {
      fs.rmSync(full, { recursive: true, force: true });
      deleted += 1;
    } catch {
      skipped += 1;
    }
  }
  return { deleted, skipped };
}

// IPC: Scan safe cleanup targets for real disk sizes
ipcMain.handle('kp:scan-cleanup-targets', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Gerçek disk temizleyici yalnızca Windows üzerinde çalışır.', targets: [] };
  }
  const defs = getCleanupTargetDefinitions();
  const psExe = resolvePowerShellExe();
  const results = [];

  for (const def of defs) {
    if (def.type === 'recycle') {
      let bytes = 0;
      let files = 0;
      const ps = `try { $r = (New-Object -ComObject Shell.Application).NameSpace(10).Items(); $b = 0; $c = 0; foreach ($i in $r) { $b += [int64]$i.Size; $c += 1 }; @{ bytes=$b; files=$c } | ConvertTo-Json -Compress } catch { '{"bytes":0,"files":0}' }`;
      const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 10000);
      if (res.ok && res.stdout) {
        try {
          const parsed = JSON.parse(res.stdout);
          bytes = Number(parsed.bytes) || 0;
          files = Number(parsed.files) || 0;
        } catch {
          // ignore
        }
      }
      results.push({
        id: def.id,
        name: def.name,
        description: def.description,
        requiresAdmin: def.requiresAdmin,
        sizeBytes: bytes,
        fileCount: files,
      });
    } else {
      let bytes = 0;
      let files = 0;
      for (const p of def.paths) {
        const st = measureFolderStats(p);
        bytes += st.bytes;
        files += st.files;
      }
      results.push({
        id: def.id,
        name: def.name,
        description: def.description,
        requiresAdmin: def.requiresAdmin,
        sizeBytes: bytes,
        fileCount: files,
      });
    }
  }

  return { ok: true, targets: results };
});

// IPC: Clean selected safe targets and return real freed bytes
ipcMain.handle('kp:clean-targets', async (_event, targetIds) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Gerçek disk temizleyici yalnızca Windows üzerinde çalışır.', freedBytes: 0, results: [] };
  }
  if (!Array.isArray(targetIds) || targetIds.length === 0) {
    return { ok: false, error: 'Temizlenecek hedef seçilmedi.', freedBytes: 0, results: [] };
  }
  const defs = getCleanupTargetDefinitions().filter((d) => targetIds.includes(d.id));
  const psExe = resolvePowerShellExe();
  let totalFreed = 0;
  const results = [];

  for (const def of defs) {
    if (def.type === 'recycle') {
      const beforeRes = await runCommandAsync(
        psExe,
        ['-NoProfile', '-Command', `try { $r = (New-Object -ComObject Shell.Application).NameSpace(10).Items(); $b = 0; foreach ($i in $r) { $b += [int64]$i.Size }; Write-Output $b } catch { Write-Output 0 }`],
        10000
      );
      const before = parseInt(beforeRes.stdout, 10) || 0;
      const cleanRes = await runCommandAsync(
        psExe,
        ['-NoProfile', '-Command', 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue'],
        30000
      );
      const freed = cleanRes.ok ? before : 0;
      totalFreed += freed;
      results.push({ id: def.id, ok: cleanRes.ok, freedBytes: freed });
    } else if (def.type === 'winupdate') {
      const before = def.paths.reduce((acc, p) => acc + measureFolderStats(p).bytes, 0);
      await runCommandAsync(
        psExe,
        ['-NoProfile', '-Command', 'Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue'],
        15000
      );
      for (const p of def.paths) emptyDirectoryContents(p);
      await runCommandAsync(
        psExe,
        ['-NoProfile', '-Command', 'Start-Service -Name wuauserv -ErrorAction SilentlyContinue'],
        15000
      );
      const after = def.paths.reduce((acc, p) => acc + measureFolderStats(p).bytes, 0);
      const freed = Math.max(0, before - after);
      totalFreed += freed;
      results.push({ id: def.id, ok: true, freedBytes: freed });
    } else {
      const before = def.paths.reduce((acc, p) => acc + measureFolderStats(p).bytes, 0);
      for (const p of def.paths) emptyDirectoryContents(p);
      const after = def.paths.reduce((acc, p) => acc + measureFolderStats(p).bytes, 0);
      const freed = Math.max(0, before - after);
      totalFreed += freed;
      results.push({ id: def.id, ok: true, freedBytes: freed });
    }
  }

  return { ok: true, freedBytes: totalFreed, results };
});

// IPC: Gaming & Performance state (Power plan, Game Mode, HAGS, Game DVR, Mouse accel, services)
ipcMain.handle('kp:get-performance-state', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Performans denetimi yalnızca Windows üzerinde çalışır.' };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    $activePlan = '';
    try { $activePlan = (powercfg /getactivescheme) -join ' ' } catch {}
    $gameMode = $null;
    try { $gameMode = (Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -ErrorAction SilentlyContinue).AutoGameModeEnabled } catch {}
    $gameDvr = $null;
    try { $gameDvr = (Get-ItemProperty -LiteralPath 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -ErrorAction SilentlyContinue).GameDVR_Enabled } catch {}
    $hags = $null;
    try { $hags = (Get-ItemProperty -LiteralPath 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -ErrorAction SilentlyContinue).HwSchMode } catch {}
    $mouseSpeed = $null;
    try { $mouseSpeed = (Get-ItemProperty -LiteralPath 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -ErrorAction SilentlyContinue).MouseSpeed } catch {}
    $svcs = @('SysMain','DiagTrack','XblAuthManager','MapsBroker') | ForEach-Object {
      $s = Get-Service -Name $_ -ErrorAction SilentlyContinue;
      if ($s) {
        [pscustomobject]@{
          name = $s.Name;
          displayName = $s.DisplayName;
          status = [string]$s.Status;
          startType = [string]$s.StartType;
        }
      }
    };
    @{
      activePlan = $activePlan;
      gameMode = if ($gameMode -eq 0) { $false } else { $true };
      gameDvrOff = ($gameDvr -eq 0);
      hagsEnabled = ($hags -eq 2);
      mouseAccelOff = ($mouseSpeed -eq '0');
      services = @($svcs);
    } | ConvertTo-Json -Depth 4 -Compress
  `;
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 15000);
  if (!res.ok || !res.stdout) {
    return { ok: false, error: res.stderr || 'Performans durumu okunamadı.' };
  }
  try {
    return { ok: true, state: JSON.parse(res.stdout) };
  } catch {
    return { ok: false, error: 'Performans verisi ayrıştırılamadı.' };
  }
});

// IPC: Toggle safe background service (start/stop/manual/disabled)
ipcMain.handle('kp:set-service-mode', async (_event, serviceName, action) => {
  const ALLOWED = ['SysMain', 'DiagTrack', 'XblAuthManager', 'MapsBroker'];
  if (process.platform !== 'win32') return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  if (!ALLOWED.includes(serviceName)) return { ok: false, error: 'İzin verilmeyen servis.' };
  const psExe = resolvePowerShellExe();
  let cmd = '';
  if (action === 'disable') {
    cmd = `Stop-Service -Name '${serviceName}' -Force -ErrorAction SilentlyContinue; Set-Service -Name '${serviceName}' -StartupType Disabled`;
  } else if (action === 'enable') {
    cmd = `Set-Service -Name '${serviceName}' -StartupType Automatic; Start-Service -Name '${serviceName}' -ErrorAction SilentlyContinue`;
  } else if (action === 'manual') {
    cmd = `Set-Service -Name '${serviceName}' -StartupType Manual`;
  } else {
    return { ok: false, error: 'Geçersiz işlem.' };
  }
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', cmd], 15000);
  return { ok: res.ok, error: res.ok ? undefined : res.stderr || 'Yönetici izni gerekebilir.' };
});

// IPC: Real ping latency test against Cloudflare, Google & Quad9
ipcMain.handle('kp:run-ping-test', async () => {
  const targets = [
    { host: '1.1.1.1', label: 'Cloudflare DNS' },
    { host: '8.8.8.8', label: 'Google DNS' },
    { host: '9.9.9.9', label: 'Quad9 DNS' },
  ];
  const psExe = resolvePowerShellExe();
  if (process.platform !== 'win32') {
    return { ok: false, error: 'ICMP ping testi masaüstü Windows uygulamasında çalışır.', results: [] };
  }
  const results = [];
  for (const t of targets) {
    const ps = `try { $p = Test-Connection -ComputerName '${t.host}' -Count 4 -ErrorAction Stop; $avg = [math]::Round(($p | Measure-Object -Property ResponseTime -Average).Average, 1); $min = ($p | Measure-Object -Property ResponseTime -Minimum).Minimum; $max = ($p | Measure-Object -Property ResponseTime -Maximum).Maximum; @{ ok=$true; avg=$avg; min=$min; max=$max; count=$p.Count } | ConvertTo-Json -Compress } catch { '{"ok":false}' }`;
    const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 15000);
    let parsed = { ok: false };
    try {
      parsed = JSON.parse(res.stdout || '{"ok":false}');
    } catch {
      parsed = { ok: false };
    }
    results.push({
      host: t.host,
      label: t.label,
      ok: Boolean(parsed.ok),
      avgMs: parsed.ok ? Number(parsed.avg) : null,
      minMs: parsed.ok ? Number(parsed.min) : null,
      maxMs: parsed.ok ? Number(parsed.max) : null,
    });
  }
  return { ok: true, results };
});

// IPC: List installed Windows programs from Registry Uninstall keys
ipcMain.handle('kp:list-installed-apps', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yüklü program yöneticisi yalnızca Windows üzerinde çalışır.', apps: [] };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    $paths = @(
      'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
    );
    $seen = @{};
    $list = @();
    foreach ($path in $paths) {
      Get-ItemProperty -Path $path -ErrorAction SilentlyContinue | ForEach-Object {
        $name = [string]$_.DisplayName;
        if (-not [string]::IsNullOrWhiteSpace($name) -and -not $_.SystemComponent -and -not [string]::IsNullOrWhiteSpace([string]$_.UninstallString)) {
          $key = $name.Trim().ToLower();
          if (-not $seen.ContainsKey($key)) {
            $seen[$key] = $true;
            $sizeKb = 0;
            if ($_.EstimatedSize) { $sizeKb = [int64]$_.EstimatedSize }
            $list += [pscustomobject]@{
              name = $name.Trim();
              publisher = [string]$_.Publisher;
              version = [string]$_.DisplayVersion;
              sizeMb = [math]::Round($sizeKb / 1024, 1);
              uninstallString = [string]$_.UninstallString;
              installDate = [string]$_.InstallDate;
            };
          }
        }
      }
    }
    $list | Sort-Object name | ConvertTo-Json -Depth 2 -Compress
  `;
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 25000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Yüklü programlar okunamadı.', apps: [] };
  }
  try {
    const parsed = res.stdout ? JSON.parse(res.stdout) : [];
    const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return { ok: true, apps: arr };
  } catch {
    return { ok: true, apps: [] };
  }
});

// IPC: Launch app uninstaller safely (cmd.exe handles quoted UninstallString syntax reliably)
ipcMain.handle('kp:uninstall-app', async (_event, uninstallString) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  if (typeof uninstallString !== 'string' || !uninstallString.trim()) {
    return { ok: false, error: 'Geçersiz kaldırma komutu.' };
  }
  const cmdExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
  const trimmed = uninstallString.trim();
  return new Promise((resolve) => {
    execFile(
      cmdExe,
      ['/d', '/s', '/c', trimmed],
      {
        windowsHide: false,
        timeout: 180000,
        windowsVerbatimArguments: true,
      },
      (error, _stdout, stderr) => {
        if (error) {
          resolve({ ok: false, error: String(stderr || error.message || 'Kaldırma başlatılamadı.').trim() });
        } else {
          resolve({ ok: true });
        }
      }
    );
  });
});

// IPC: Export Windows drivers to a user-selected folder via pnputil
ipcMain.handle('kp:export-drivers', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Sürücü yedekleme yalnızca Windows üzerinde çalışır.' };
  }
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Sürücülerin yedekleneceği klasörü seçin',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (picked.canceled || !picked.filePaths[0]) {
    return { ok: false, canceled: true };
  }
  const dest = path.join(picked.filePaths[0], 'KurulumPro-Surucu-Yedek');
  try {
    fs.mkdirSync(dest, { recursive: true });
  } catch (err) {
    return { ok: false, error: `Klasör oluşturulamadı: ${err.message}` };
  }
  const res = await runCommandAsync('pnputil.exe', ['/export-driver', '*', dest], 300000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || res.stdout || 'Sürücü yedekleme başarısız (Yönetici izni gerekir).' };
  }
  return { ok: true, folder: dest, output: res.stdout };
});

// IPC: Restore Windows drivers from a backup folder via pnputil
ipcMain.handle('kp:restore-drivers', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Sürücü geri yükleme yalnızca Windows üzerinde çalışır.' };
  }
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Yedeklenen sürücü klasörünü seçin (.inf içeren)',
    properties: ['openDirectory'],
  });
  if (picked.canceled || !picked.filePaths[0]) {
    return { ok: false, canceled: true };
  }
  const srcPattern = path.join(picked.filePaths[0], '*.inf');
  const res = await runCommandAsync('pnputil.exe', ['/add-driver', srcPattern, '/subdirs', '/install'], 300000);
  return {
    ok: res.ok,
    folder: picked.filePaths[0],
    output: res.stdout,
    error: res.ok ? undefined : res.stderr || res.stdout || 'Geri yükleme başarısız (Yönetici izni gerekir).',
  };
});

// IPC: List saved Wi-Fi profiles and passwords (netsh)
ipcMain.handle('kp:get-wifi-profiles', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Wi-Fi yedekleme yalnızca Windows üzerinde çalışır.', profiles: [] };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    $out = @();
    $names = netsh wlan show profiles | Select-String ':\\s+(.+)$' | ForEach-Object { $_.Matches.Groups[1].Value.Trim() } | Where-Object { $_ -ne '' } | Select-Object -Unique;
    foreach ($n in $names) {
      $detail = netsh wlan show profile name="$n" key=clear;
      $pwLine = $detail | Select-String 'Key Content\\s*:\\s*(.+)$|Anahtar İçeriği\\s*:\\s*(.+)$';
      $pw = '';
      if ($pwLine) {
        $g1 = $pwLine.Matches[0].Groups[1].Value;
        $g2 = $pwLine.Matches[0].Groups[2].Value;
        $pw = if ($g1) { $g1.Trim() } else { $g2.Trim() };
      }
      $authLine = $detail | Select-String 'Authentication\\s*:\\s*(.+)$|Kimlik Doğrulaması\\s*:\\s*(.+)$';
      $auth = '';
      if ($authLine) {
        $a1 = $authLine.Matches[0].Groups[1].Value;
        $a2 = $authLine.Matches[0].Groups[2].Value;
        $auth = if ($a1) { $a1.Trim() } else { $a2.Trim() };
      }
      $out += [pscustomobject]@{ ssid = $n; password = $pw; auth = $auth };
    }
    $out | ConvertTo-Json -Compress
  `;
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 20000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Wi-Fi profilleri okunamadı.', profiles: [] };
  }
  try {
    const parsed = res.stdout ? JSON.parse(res.stdout) : [];
    const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return { ok: true, profiles: arr };
  } catch {
    return { ok: true, profiles: [] };
  }
});

// IPC: Generate and parse Windows battery health report
ipcMain.handle('kp:get-battery-report', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Pil raporu yalnızca Windows üzerinde çalışır.' };
  }
  const reportPath = path.join(os.tmpdir(), 'kurulum-pro-battery-report.html');
  const res = await runCommandAsync('powercfg.exe', ['/batteryreport', '/output', reportPath], 20000);
  if (!res.ok || !fs.existsSync(reportPath)) {
    return { ok: false, hasBattery: false, error: 'Bu cihazda pil algılanmadı veya rapor oluşturulamadı.' };
  }
  try {
    const html = fs.readFileSync(reportPath, 'utf8');
    const designMatch = html.match(/DESIGN CAPACITY[^0-9]*([0-9,.\s]+)\s*mWh/i);
    const fullMatch = html.match(/FULL CHARGE CAPACITY[^0-9]*([0-9,.\s]+)\s*mWh/i);
    const cycleMatch = html.match(/CYCLE COUNT[^0-9]*([0-9,.\s]+)/i);
    const parseNum = (m) => (m ? parseInt(m[1].replace(/[^0-9]/g, ''), 10) || 0 : 0);
    const designMwh = parseNum(designMatch);
    const fullMwh = parseNum(fullMatch);
    const cycleCount = parseNum(cycleMatch);
    const healthPercent = designMwh > 0 && fullMwh > 0 ? Math.min(100, Math.round((fullMwh / designMwh) * 100)) : null;
    return {
      ok: true,
      hasBattery: designMwh > 0 || fullMwh > 0,
      designMwh,
      fullMwh,
      cycleCount: cycleCount || null,
      healthPercent,
      reportPath,
    };
  } catch {
    return { ok: false, hasBattery: false, error: 'Pil raporu okunamadı.' };
  }
});

ipcMain.handle('kp:open-path', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !filePath.trim()) return { ok: false };
  const resolved = path.resolve(filePath);
  const tmpDir = path.resolve(os.tmpdir());
  if (!resolved.startsWith(tmpDir) && !resolved.toLowerCase().includes('kurulumpro')) {
    return { ok: false, error: 'Güvenlik nedeniyle bu yol açılamadı.' };
  }
  const err = await shell.openPath(resolved);
  return { ok: !err, error: err || undefined };
});

// IPC: Recent critical Windows System events / BSOD summary (last 14 days)
ipcMain.handle('kp:get-recent-errors', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Olay günlüğü yalnızca Windows üzerinde çalışır.', events: [] };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    try {
      $ev = Get-WinEvent -FilterHashtable @{ LogName='System'; Level=1,2; StartTime=(Get-Date).AddDays(-14) } -MaxEvents 20 -ErrorAction SilentlyContinue |
        Select-Object @{n='time';e={$_.TimeCreated.ToString('yyyy-MM-dd HH:mm')}},
                      @{n='level';e={if ($_.Level -eq 1) {'Kritik'} else {'Hata'}}},
                      @{n='source';e={[string]$_.ProviderName}},
                      @{n='eventId';e={[int]$_.Id}},
                      @{n='message';e={([string]$_.Message -replace '\\s+', ' ').Substring(0, [math]::Min(180, ([string]$_.Message -replace '\\s+', ' ').Length))}};
      @($ev) | ConvertTo-Json -Compress
    } catch { '[]' }
  `;
  const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 20000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Olay günlüğü okunamadı.', events: [] };
  }
  try {
    const parsed = res.stdout ? JSON.parse(res.stdout) : [];
    const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return { ok: true, events: arr };
  } catch {
    return { ok: true, events: [] };
  }
});
