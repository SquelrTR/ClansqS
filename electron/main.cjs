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
