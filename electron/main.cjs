const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const https = require('https');
const { execFile, spawn } = require('child_process');

let mainWindow = null;
let wizardWindow = null;
let cachedWingetPath = null;

function getWizardStatePath() {
  return path.join(app.getPath('userData'), 'wizard-install-state.json');
}

function getExeInstallStamp() {
  try {
    const exePath = process.execPath;
    const st = fs.statSync(exePath);
    return `${app.getVersion()}::${exePath.toLowerCase()}::${Math.round(st.mtimeMs)}::${st.size}`;
  } catch {
    return `${app.getVersion()}::unknown`;
  }
}

function hasCompletedWizardForCurrentInstall() {
  try {
    const raw = fs.readFileSync(getWizardStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    return Boolean(parsed && parsed.completed === true && parsed.installStamp === getExeInstallStamp());
  } catch {
    return false;
  }
}

function markWizardCompletedForCurrentInstall() {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(
      getWizardStatePath(),
      JSON.stringify(
        {
          completed: true,
          version: app.getVersion(),
          installStamp: getExeInstallStamp(),
          completedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf8'
    );
  } catch {
    // Ignore write failure
  }
}

function resolveSystemExe(exeName) {
  if (process.platform !== 'win32') return exeName;
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  const candidates = [
    path.join(sysRoot, 'System32', exeName),
    path.join(sysRoot, 'Sysnative', exeName),
    exeName,
  ];
  for (const c of candidates) {
    if (!path.isAbsolute(c) || fs.existsSync(c)) return c;
  }
  return exeName;
}

function resolvePowerShellExe() {
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  const candidates = [
    path.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    path.join(sysRoot, 'Sysnative', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PowerShell', '7', 'pwsh.exe'),
    'powershell.exe',
    'pwsh.exe',
  ];
  for (const candidate of candidates) {
    if (!path.isAbsolute(candidate) || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'powershell.exe';
}

function buildSafeEnv(extra = {}) {
  const env = { ...process.env, ...extra, LANG: 'en_US.UTF-8' };
  if (process.platform === 'win32') {
    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'Path';
    const extraPaths = [
      path.join(sysRoot, 'System32'),
      sysRoot,
      path.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0'),
      path.join(localApp, 'Microsoft', 'WindowsApps'),
    ];
    const existing = env[pathKey] || '';
    env[pathKey] = [...extraPaths, existing].filter(Boolean).join(';');
  }
  return env;
}

function pathExistsOrReparse(targetPath) {
  if (!targetPath) return false;
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch {
    return fs.existsSync(targetPath);
  }
}

function findWingetInFilesystem() {
  const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const homeLocalApp = path.join(os.homedir(), 'AppData', 'Local');
  const aliasCandidates = [
    path.join(localApp, 'Microsoft', 'WindowsApps', 'winget.exe'),
    path.join(homeLocalApp, 'Microsoft', 'WindowsApps', 'winget.exe'),
  ];
  for (const candidate of aliasCandidates) {
    if (pathExistsOrReparse(candidate)) return candidate;
  }

  // Direct WindowsApps package binary lookup (avoids App Execution Alias quirks)
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const winAppsDir = path.join(pf, 'WindowsApps');
  try {
    if (fs.existsSync(winAppsDir)) {
      const dirs = fs
        .readdirSync(winAppsDir)
        .filter((d) => /^Microsoft\.DesktopAppInstaller_.*_(x64|neutral|arm64)__8wekyb3d8bbwe$/i.test(d))
        .sort()
        .reverse();
      for (const dir of dirs) {
        const exe = path.join(winAppsDir, dir, 'winget.exe');
        if (pathExistsOrReparse(exe)) return exe;
      }
    }
  } catch {
    // WindowsApps listing may require elevation; fallback to PowerShell lookup below
  }
  return null;
}

function runCommandAsync(exe, args, timeoutMs = 120000, extraEnv = {}) {
  return new Promise((resolve) => {
    execFile(
      exe,
      args,
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 8 * 1024 * 1024,
        env: buildSafeEnv(extraEnv),
      },
      (error, stdout, stderr) => {
        const errMsg = error ? error.message || '' : '';
        const isEnoent = Boolean(error && (error.code === 'ENOENT' || /ENOENT/i.test(errMsg)));
        resolve({
          ok: !error,
          code: error && typeof error.code === 'number' ? error.code : isEnoent ? 9009 : error ? 1 : 0,
          enoent: isEnoent,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || errMsg).trim(),
        });
      }
    );
  });
}

async function resolveWingetExeAsync() {
  if (cachedWingetPath && pathExistsOrReparse(cachedWingetPath)) {
    return cachedWingetPath;
  }
  const fsFound = findWingetInFilesystem();
  if (fsFound) {
    cachedWingetPath = fsFound;
    return fsFound;
  }
  if (process.platform === 'win32') {
    const psExe = resolvePowerShellExe();
    const ps = `
      $w = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source;
      if (-not $w) {
        $pkg = Get-AppxPackage -Name Microsoft.DesktopAppInstaller -ErrorAction SilentlyContinue | Select-Object -First 1;
        if ($pkg -and $pkg.InstallLocation) {
          $cand = Join-Path $pkg.InstallLocation 'winget.exe';
          if (Test-Path -LiteralPath $cand) { $w = $cand }
        }
      }
      if (-not $w) {
        $cand2 = Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\winget.exe';
        if (Test-Path -LiteralPath $cand2) { $w = $cand2 }
      }
      if ($w) { Write-Output $w }
    `;
    const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', ps], 10000);
    if (res.ok && res.stdout) {
      const resolved = res.stdout.split(/\r?\n/)[0].trim();
      if (resolved) {
        cachedWingetPath = resolved;
        return resolved;
      }
    }
  }
  return null;
}

async function runWingetCommand(args, timeoutMs = 180000) {
  if (process.platform !== 'win32') {
    return { ok: false, code: 1, stdout: '', stderr: 'Winget yalnızca Windows üzerinde çalışır.' };
  }
  const wingetExe = await resolveWingetExeAsync();
  if (wingetExe) {
    const direct = await runCommandAsync(wingetExe, args, timeoutMs);
    const aliasBlocked =
      direct.enoent ||
      /ENOENT|EACCES|EINVAL|UNKNOWN|cannot be accessed|erişilemiyor|is not recognized|tanınmıyor/i.test(
        direct.stderr || ''
      );
    if (direct.ok || !aliasBlocked) return direct;
    cachedWingetPath = null;
  }

  // Fallback through PowerShell which resolves WindowsApps aliases & Appx locations natively
  const psExe = resolvePowerShellExe();
  const ps = `
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8;
    $OutputEncoding = [System.Text.Encoding]::UTF8;
    $argsList = @($env:KP_WG_ARGS | ConvertFrom-Json);
    $w = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source;
    if (-not $w) {
      $candLocal = Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\winget.exe';
      if (Test-Path -LiteralPath $candLocal) { $w = $candLocal }
    }
    if (-not $w) {
      $pkg = Get-AppxPackage -Name Microsoft.DesktopAppInstaller -ErrorAction SilentlyContinue | Select-Object -First 1;
      if ($pkg -and $pkg.InstallLocation) {
        $candPkg = Join-Path $pkg.InstallLocation 'winget.exe';
        if (Test-Path -LiteralPath $candPkg) { $w = $candPkg }
      }
    }
    if (-not $w) { exit 9009 }
    & $w @argsList
    exit $LASTEXITCODE
  `;
  const psRes = await runCommandAsync(
    psExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    timeoutMs,
    { KP_WG_ARGS: JSON.stringify(args) }
  );

  const psMissing =
    psRes.code === 9009 ||
    psRes.enoent ||
    /not recognized|tanınmıyor|cannot be found|bulunamıyor/i.test(psRes.stderr || '');

  if (psMissing) {
    cachedWingetPath = null;
    return {
      ok: false,
      code: 9009,
      wingetMissing: true,
      stdout: '',
      stderr: 'Winget (Uygulama Yükleyicisi) bu Windows sisteminde bulunamadı veya devre dışı.',
    };
  }
  return psRes;
}

function stripAnsiAndSpinners(raw) {
  return String(raw || '')
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/[\r]+/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*[-\\|/█▒░]+\s*$/.test(l))
    .join('\n');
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

function isAllowedGitHubApiHost(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'api.github.com' ||
      parsed.hostname === 'github.com' ||
      parsed.hostname === 'objects.githubusercontent.com' ||
      parsed.hostname.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function fetchJsonHttps(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) return reject(new Error('Çok fazla yönlendirme.'));
    if (!isAllowedGitHubApiHost(url)) {
      return reject(new Error('Güvenilmeyen API adresi reddedildi.'));
    }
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
          const nextUrl = new URL(res.headers.location, url).toString();
          return fetchJsonHttps(nextUrl, redirectCount + 1).then(resolve, reject);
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
  const cleaned = stripAnsiAndSpinners(rawStdout);
  const lines = cleaned.split(/\n/);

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
    // Stop at summary lines such as "4 upgrades available." or "4 yükseltme kullanılabilir."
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

    if (!id || id.includes('…') || !/^[A-Za-z0-9._+-]+$/.test(id)) continue;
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

function wireSafeNavigation(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  const allowedOrigin = devUrl ? new URL(devUrl).origin : null;

  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (allowedOrigin && parsed.origin === allowedOrigin) return;
      if (!allowedOrigin && parsed.protocol === 'file:') return;
      event.preventDefault();
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString());
      }
    } catch {
      event.preventDefault();
    }
  });
}

function createWindow(showImmediately = true) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    return mainWindow;
  }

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
            color: '#000000',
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
    if (showImmediately && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  wireSafeNavigation(mainWindow);

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  return mainWindow;
}

function createWizardWindow() {
  if (wizardWindow && !wizardWindow.isDestroyed()) {
    if (wizardWindow.isMinimized()) wizardWindow.restore();
    wizardWindow.focus();
    return wizardWindow;
  }

  const isWin = process.platform === 'win32';
  wizardWindow = new BrowserWindow({
    width: 780,
    height: 640,
    minWidth: 680,
    minHeight: 540,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    center: true,
    backgroundColor: '#000000',
    show: false,
    autoHideMenuBar: true,
    title: 'Kurulum Pro · Kurulum Sihirbazı',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    ...(isWin
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: '#0a0a0c',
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

  wizardWindow.once('ready-to-show', () => {
    if (wizardWindow && !wizardWindow.isDestroyed()) {
      wizardWindow.show();
    }
  });

  wizardWindow.on('closed', () => {
    wizardWindow = null;
  });

  wireSafeNavigation(wizardWindow);

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    const u = new URL(devUrl);
    u.searchParams.set('view', 'wizard');
    wizardWindow.loadURL(u.toString());
  } else {
    wizardWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      query: { view: 'wizard' },
    });
  }

  return wizardWindow;
}

// Single-instance lock so launching Setup / shortcut focuses existing window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const targetWin =
      wizardWindow && !wizardWindow.isDestroyed()
        ? wizardWindow
        : mainWindow && !mainWindow.isDestroyed()
          ? mainWindow
          : null;
    if (targetWin) {
      if (targetWin.isMinimized()) targetWin.restore();
      targetWin.focus();
    }
  });

  app.whenReady().then(() => {
    if (!hasCompletedWizardForCurrentInstall()) {
      createWizardWindow();
    } else {
      createWindow();
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        if (!hasCompletedWizardForCurrentInstall()) {
          createWizardWindow();
        } else {
          createWindow();
        }
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC: Complete Setup Wizard -> persist per-install flag & launch/update main window
ipcMain.handle('kp:complete-wizard-launch', async () => {
  markWizardCompletedForCurrentInstall();

  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('kp:wizard-applied');
    } catch {
      // Ignore send error
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  } else {
    const win = createWindow(true);
    win.once('ready-to-show', () => {
      if (wizardWindow && !wizardWindow.isDestroyed()) {
        wizardWindow.close();
      }
    });
    return { ok: true };
  }

  if (wizardWindow && !wizardWindow.isDestroyed()) {
    wizardWindow.close();
  }
  return { ok: true };
});

// IPC: Open standalone small Setup Wizard window on demand
ipcMain.handle('kp:open-wizard-window', async () => {
  createWizardWindow();
  return { ok: true };
});

// IPC: App Version
ipcMain.handle('kp:get-app-version', async () => app.getVersion());

// IPC: Open official external website safely
ipcMain.handle('kp:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !url.trim()) {
    return { ok: false, error: 'Geçersiz bağlantı.' };
  }
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Yalnızca HTTP/HTTPS bağlantıları açılabilir.' };
    }
    await shell.openExternal(parsed.toString());
    return { ok: true };
  } catch {
    return { ok: false, error: 'Geçersiz bağlantı biçimi.' };
  }
});

// IPC: Real Windows / OS System Specifications
ipcMain.handle('kp:get-system-specs', async () => {
  const cpus = os.cpus();
  const uptimeSec = os.uptime();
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
    uptimeHours: Number((uptimeSec / 3600).toFixed(1)),
    gpuName: null,
    gpuDriverVersion: null,
    motherboard: null,
    systemModel: null,
    biosVersion: null,
    biosDate: null,
    biosMode: null,
    secureBoot: null,
    tpmStatus: null,
    ramSummary: null,
    windowsDisplayVersion: null,
    windowsBuild: null,
    installDateIso: null,
    lastBootIso: new Date(Date.now() - uptimeSec * 1000).toISOString(),
    licenseStatus: null,
    powerPlan: null,
    disks: [],
  };

  if (process.platform === 'win32') {
    const psExe = resolvePowerShellExe();
    const psQuery = `
      $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue | Select-Object -First 1;
      $cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue | Select-Object -First 1;
      $gpu = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Select-Object -First 1;
      $board = Get-CimInstance Win32_BaseBoard -ErrorAction SilentlyContinue | Select-Object -First 1;
      $bios = Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue | Select-Object -First 1;
      $ramSticks = @(Get-CimInstance Win32_PhysicalMemory -ErrorAction SilentlyContinue);
      $disks = @(Get-PhysicalDisk -ErrorAction SilentlyContinue | Select-Object FriendlyName, MediaType, HealthStatus, @{n='SizeGB';e={[math]::Round($_.Size/1GB,0)}});

      $regCv = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion' -ErrorAction SilentlyContinue;
      $displayVer = if ($regCv -and $regCv.DisplayVersion) { [string]$regCv.DisplayVersion } elseif ($regCv -and $regCv.ReleaseId) { [string]$regCv.ReleaseId } else { $null };
      $buildStr = if ($os -and $os.BuildNumber) {
        if ($regCv -and $regCv.UBR) { "$($os.BuildNumber).$($regCv.UBR)" } else { "$($os.BuildNumber)" }
      } else { $null };

      $installIso = $null;
      if ($os -and $os.InstallDate) {
        try { $installIso = ([DateTime]$os.InstallDate).ToUniversalTime().ToString('o') } catch {}
      } elseif ($regCv -and $regCv.InstallDate) {
        try { $installIso = ([DateTimeOffset]::FromUnixTimeSeconds([int64]$regCv.InstallDate)).UtcDateTime.ToString('o') } catch {}
      }

      $lastBootIso = $null;
      if ($os -and $os.LastBootUpTime) {
        try { $lastBootIso = ([DateTime]$os.LastBootUpTime).ToUniversalTime().ToString('o') } catch {}
      }

      $biosDate = $null;
      if ($bios -and $bios.ReleaseDate) {
        try { $biosDate = ([DateTime]$bios.ReleaseDate).ToString('yyyy-MM-dd') } catch {}
      }

      $biosMode = $null;
      $secureBoot = $null;
      try {
        $sb = Confirm-SecureBootUEFI -ErrorAction Stop;
        $biosMode = 'UEFI';
        $secureBoot = if ($sb) { 'Açık' } else { 'Kapalı' };
      } catch {
        if ($_.Exception.Message -match 'not supported|desteklenmiyor') {
          $biosMode = 'Legacy (MBR)';
          $secureBoot = 'Desteklenmiyor';
        }
      }

      $tpmStatus = $null;
      try {
        $tpm = Get-Tpm -ErrorAction Stop;
        if ($tpm.TpmPresent) {
          $tpmStatus = if ($tpm.TpmReady) { 'Hazır (Etkin)' } else { 'Mevcut (Hazır Değil)' };
        } else {
          $tpmStatus = 'Bulunamadı';
        }
      } catch {}

      $ramSummary = $null;
      if ($ramSticks.Count -gt 0) {
        $speed = ($ramSticks | Where-Object { $_.ConfiguredClockSpeed -gt 0 } | Select-Object -First 1 -ExpandProperty ConfiguredClockSpeed);
        if (-not $speed) { $speed = ($ramSticks | Where-Object { $_.Speed -gt 0 } | Select-Object -First 1 -ExpandProperty Speed); }
        $memTypeCode = ($ramSticks | Select-Object -First 1 -ExpandProperty SMBIOSMemoryType);
        $memType = switch ($memTypeCode) {
          24 { 'DDR3' }
          26 { 'DDR4' }
          30 { 'LPDDR4' }
          34 { 'DDR5' }
          35 { 'LPDDR5' }
          default { $null }
        };
        $perStickGb = [math]::Round($ramSticks[0].Capacity / 1GB, 0);
        $parts = @("$($ramSticks.Count) × $perStickGb GB");
        if ($memType) { $parts += $memType }
        if ($speed) { $parts += "$speed MHz" }
        $ramSummary = ($parts -join ' · ');
      }

      $licenseStatus = $null;
      try {
        $lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" -ErrorAction Stop | Select-Object -First 1;
        if ($lic) {
          $licenseStatus = switch ([int]$lic.LicenseStatus) {
            1 { 'Etkinleştirildi' }
            2 { 'Deneme Süresi' }
            5 { 'Bildirim Modu' }
            default { 'Etkinleştirilmedi' }
          };
        }
      } catch {}

      $powerPlan = $null;
      try {
        $pp = Get-CimInstance -Namespace root\\cimv2\\power -ClassName Win32_PowerPlan -Filter 'IsActive = TRUE' -ErrorAction Stop | Select-Object -First 1;
        if ($pp -and $pp.ElementName) { $powerPlan = [string]$pp.ElementName }
      } catch {}

      $sysModel = if ($cs) { ("$($cs.Manufacturer) $($cs.Model)").Trim() } else { $null };

      @{
        gpuName = if ($gpu) { $gpu.Name } else { $null };
        gpuDriverVersion = if ($gpu -and $gpu.DriverVersion) { [string]$gpu.DriverVersion } else { $null };
        motherboard = if ($board) { ($board.Manufacturer + ' ' + $board.Product).Trim() } else { $null };
        systemModel = $sysModel;
        biosVersion = if ($bios) { $bios.SMBIOSBIOSVersion } else { $null };
        biosDate = $biosDate;
        biosMode = $biosMode;
        secureBoot = $secureBoot;
        tpmStatus = $tpmStatus;
        ramSummary = $ramSummary;
        windowsDisplayVersion = $displayVer;
        windowsBuild = $buildStr;
        installDateIso = $installIso;
        lastBootIso = $lastBootIso;
        licenseStatus = $licenseStatus;
        powerPlan = $powerPlan;
        disks = $disks;
      } | ConvertTo-Json -Depth 3 -Compress
    `;
    const res = await runCommandAsync(psExe, ['-NoProfile', '-Command', psQuery], 15000);
    if (res.ok && res.stdout) {
      try {
        const parsed = JSON.parse(res.stdout);
        base.gpuName = parsed.gpuName || null;
        base.gpuDriverVersion = parsed.gpuDriverVersion || null;
        base.motherboard = parsed.motherboard || null;
        base.systemModel = parsed.systemModel || null;
        base.biosVersion = parsed.biosVersion || null;
        base.biosDate = parsed.biosDate || null;
        base.biosMode = parsed.biosMode || null;
        base.secureBoot = parsed.secureBoot || null;
        base.tpmStatus = parsed.tpmStatus || null;
        base.ramSummary = parsed.ramSummary || null;
        base.windowsDisplayVersion = parsed.windowsDisplayVersion || null;
        base.windowsBuild = parsed.windowsBuild || null;
        base.installDateIso = parsed.installDateIso || null;
        if (parsed.lastBootIso) base.lastBootIso = parsed.lastBootIso;
        base.licenseStatus = parsed.licenseStatus || null;
        base.powerPlan = parsed.powerPlan || null;
        base.disks = Array.isArray(parsed.disks) ? parsed.disks : [];
      } catch {
        // Keep base specs if CIM output parsing fails
      }
    }
  }
  return base;
});

function mapWingetError(res) {
  const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  if (
    res.code === -1978335189 ||
    /already installed|zaten yüklü|no applicable upgrade|newer package version|mevcut bir paket zaten yüklü/i.test(
      combined
    )
  ) {
    return { ...res, ok: true, alreadyInstalled: true };
  }
  if (res.code === -1978335216 || /hash mismatch|karma uyuşmazlığı|installer hash/i.test(combined)) {
    return {
      ...res,
      ok: false,
      stderr: 'Üretici kurulum dosyası doğrulama karması (hash) güncel değil. Resmi Site üzerinden indirmeyi deneyin.',
    };
  }
  if (res.code === -1978335212 || /no package found matching/i.test(combined)) {
    return {
      ...res,
      ok: false,
      stderr: 'Paket Winget deposunda bulunamadı veya kaynak dizini güncel değil ("Kaynağı Onar" ile yenileyebilirsiniz).',
    };
  }
  return res;
}

async function runWingetWithElevation(args, timeoutMs = 300000) {
  const psExe = resolvePowerShellExe();
  const ps = `
    $ErrorActionPreference = 'Stop';
    $argsList = @($env:KP_WG_ARGS | ConvertFrom-Json);
    $w = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source;
    if (-not $w) {
      $candLocal = Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\winget.exe';
      if (Test-Path -LiteralPath $candLocal) { $w = $candLocal }
    }
    if (-not $w) { exit 9009 }
    $p = Start-Process -FilePath $w -ArgumentList $argsList -Verb RunAs -Wait -PassThru;
    exit $p.ExitCode
  `;
  return runCommandAsync(
    psExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    timeoutMs,
    { KP_WG_ARGS: JSON.stringify(args) }
  );
}

// IPC: Direct Winget install inside the app (auto-repairs stale source & retries with UAC when needed)
ipcMain.handle('kp:install-winget', async (_event, wingetId) => {
  if (typeof wingetId !== 'string' || !/^[A-Za-z0-9._+-]+$/.test(wingetId)) {
    return { ok: false, code: 1, stdout: '', stderr: 'Geçersiz Winget paket kimliği.' };
  }
  const baseArgs = [
    'install',
    '--id',
    wingetId,
    '--exact',
    '--silent',
    '--disable-interactivity',
    '--accept-package-agreements',
    '--accept-source-agreements',
  ];

  let res = await runWingetCommand(baseArgs, 300000);
  if (res.wingetMissing) return res;

  let mapped = mapWingetError(res);
  if (mapped.ok) return mapped;

  let combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  // Retry after refreshing winget sources if package/source cache failed
  if (
    res.code === -1978335212 ||
    res.code === -1978335191 ||
    /no package found|source|kaynak|0x8a150014|0x8a15000f|certificate|msstore/i.test(combined)
  ) {
    await runWingetCommand(['source', 'update', '--disable-interactivity'], 90000);
    res = await runWingetCommand([...baseArgs, '--source', 'winget'], 300000);
    if (!res.ok) {
      res = await runWingetCommand(baseArgs, 300000);
    }
    mapped = mapWingetError(res);
    if (mapped.ok) return mapped;
    combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  }

  // Retry with Windows UAC elevation if installer requires Administrator permissions
  if (
    res.code === -1978335190 ||
    res.code === 740 ||
    /elevation|administrator|yönetici|access is denied|erişim engellendi|0x8a150108/i.test(combined)
  ) {
    const elev = await runWingetWithElevation(baseArgs, 300000);
    const elevMapped = mapWingetError(elev);
    if (elevMapped.ok) return elevMapped;
    return {
      ...elevMapped,
      stderr: elevMapped.stderr || 'Kurulum yönetici izni reddedildiği veya yarıda kesildiği için tamamlanamadı.',
    };
  }

  return mapped;
});

// IPC: Repair/reset stale Winget sources
ipcMain.handle('kp:repair-winget-source', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  const updateRes = await runWingetCommand(['source', 'update', '--disable-interactivity'], 90000);
  if (updateRes.wingetMissing) {
    return { ok: false, wingetMissing: true, error: updateRes.stderr };
  }
  if (updateRes.ok) return { ok: true };
  await runWingetCommand(['source', 'reset', '--force'], 60000);
  const retryRes = await runWingetCommand(['source', 'update', '--disable-interactivity'], 90000);
  return {
    ok: retryRes.ok,
    wingetMissing: retryRes.wingetMissing,
    error: retryRes.ok ? undefined : stripAnsiAndSpinners(retryRes.stderr || retryRes.stdout) || 'Kaynak güncellenemedi.',
  };
});

// IPC: Search Winget live catalog for any Windows application
ipcMain.handle('kp:search-winget', async (_event, query) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'WinGet araması yalnızca Windows masaüstü uygulamasında çalışır.', items: [] };
  }
  const cleaned = String(query || '').replace(/[\r\n\0`$|;&<>]/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 80) {
    return { ok: false, error: 'Aramak için en az 2 karakter girin.', items: [] };
  }
  const res = await runWingetCommand(
    ['search', '--query', cleaned, '--count', '18', '--source', 'winget', '--accept-source-agreements', '--disable-interactivity'],
    60000
  );
  if (res.wingetMissing) {
    return { ok: false, wingetMissing: true, error: res.stderr, items: [] };
  }
  const lines = stripAnsiAndSpinners(res.stdout || '').split(/\n/);
  const sepIdx = lines.findIndex((l) => /^-{10,}$/.test(l.trim()));
  if (sepIdx <= 0) {
    return { ok: true, items: [] };
  }
  const header = lines[sepIdx - 1];
  const cols = [];
  const colRegex = /\S+(?:\s\S+)*/g;
  let match;
  while ((match = colRegex.exec(header)) !== null) {
    cols.push({ label: match[0], start: match.index });
  }
  if (cols.length < 3) {
    return { ok: true, items: [] };
  }
  const items = [];
  for (let i = sepIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || cols[1].start >= line.length) continue;
    const getSlice = (idx) => {
      const start = cols[idx].start;
      const end = idx + 1 < cols.length ? cols[idx + 1].start : line.length;
      if (start >= line.length) return '';
      return line.slice(start, Math.min(end, line.length)).trim();
    };
    const name = getSlice(0);
    const id = getSlice(1);
    const version = getSlice(2);
    const source = cols.length >= 4 ? getSlice(cols.length - 1) : 'winget';
    if (!id || id.includes('…') || !/^[A-Za-z0-9._+-]+$/.test(id)) continue;
    items.push({
      name: name || id,
      id,
      version: version || 'Son Sürüm',
      source: source || 'winget',
    });
  }
  return { ok: true, items };
});

// IPC: Auto-register or install Microsoft Winget (App Installer)
ipcMain.handle('kp:install-winget-cli', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  const psExe = resolvePowerShellExe();

  // 1) Try re-registering existing provisioned DesktopAppInstaller first (instant, offline)
  const regRes = await runCommandAsync(
    psExe,
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe -ErrorAction Stop`,
    ],
    45000
  );
  if (regRes.ok) {
    cachedWingetPath = null;
    const found = await resolveWingetExeAsync();
    if (found) return { ok: true, method: 'register' };
  }

  // 2) Download official Microsoft.DesktopAppInstaller msixbundle from winget-cli GitHub releases
  try {
    const release = await fetchJsonHttps('https://api.github.com/repos/microsoft/winget-cli/releases/latest');
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const bundleAsset = assets.find((a) => /\.msixbundle$/i.test(String(a.name || '')));
    if (!bundleAsset || !bundleAsset.browser_download_url) {
      throw new Error('Resmi Winget paketi bulunamadı.');
    }
    const bundlePath = path.join(os.tmpdir(), 'Microsoft.DesktopAppInstaller.msixbundle');
    await downloadFileWithProgress(bundleAsset.browser_download_url, bundlePath, () => {});
    const installRes = await runCommandAsync(
      psExe,
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Add-AppxPackage -Path $env:KP_WG_BUNDLE -ErrorAction Stop`,
      ],
      180000,
      { KP_WG_BUNDLE: bundlePath }
    );
    try { fs.unlinkSync(bundlePath); } catch {}
    if (!installRes.ok) {
      return {
        ok: false,
        error: installRes.stderr || 'Winget paketi kurulamadı. Microsoft Store üzerinden "Uygulama Yükleyicisi"ni güncelleyin.',
      };
    }
    cachedWingetPath = null;
    return { ok: true, method: 'download' };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : 'Winget indirilemedi.',
    };
  }
});

// IPC: Check outdated apps via Winget
ipcMain.handle('kp:check-winget-updates', async () => {
  const res = await runWingetCommand(
    ['upgrade', '--include-unknown', '--accept-source-agreements', '--disable-interactivity'],
    90000
  );
  if (res.wingetMissing) {
    return {
      ok: false,
      wingetMissing: true,
      error: res.stderr,
      items: [],
    };
  }
  const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  const items = parseWingetUpgradeTable(res.stdout);
  if (
    items.length === 0 &&
    /no applicable upgrade|no available upgrade|yükseltme bulunamadı|güncelleme bulunamadı|no installed package found matching/i.test(
      combined
    )
  ) {
    return { ok: true, items: [], rawOutput: res.stdout };
  }
  if (!res.ok && items.length === 0) {
    return {
      ok: false,
      error: stripAnsiAndSpinners(res.stderr || res.stdout) || 'Winget çalıştırılamadı.',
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
  return runWingetCommand(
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
  return runWingetCommand(
    ['upgrade', '--all', '--silent', '--accept-package-agreements', '--accept-source-agreements'],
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
  const res = await runWingetCommand(
    ['list', '--accept-source-agreements', '--disable-interactivity'],
    90000
  );
  if (res.wingetMissing) {
    return { ok: false, wingetMissing: true, error: res.stderr, ids: [] };
  }
  const lines = stripAnsiAndSpinners(res.stdout || '').split(/\n/);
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

// IPC: Check Kurulum Pro self-update from GitHub Releases (prefers lightweight OTA zip bundle)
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

    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
    const asarExists = fs.existsSync(path.join(process.resourcesPath || '', 'app.asar'));

    const otaZipAsset = assets.find((a) => /update.*\.zip$/i.test(String(a.name || '')));
    const portableAsset = assets.find((a) => /portable.*\.exe$/i.test(String(a.name || '')));
    const setupAsset =
      assets.find((a) => /setup.*\.exe$/i.test(String(a.name || ''))) ||
      assets.find((a) => /\.exe$/i.test(String(a.name || '')));

    let chosenAsset = null;
    let updateMode = 'silent-setup';

    if (!isPortable && asarExists && otaZipAsset) {
      chosenAsset = otaZipAsset;
      updateMode = 'in-app';
    } else if (isPortable && portableAsset) {
      chosenAsset = portableAsset;
      updateMode = 'portable';
    } else if (setupAsset) {
      chosenAsset = setupAsset;
      updateMode = 'silent-setup';
    } else if (otaZipAsset && asarExists) {
      chosenAsset = otaZipAsset;
      updateMode = 'in-app';
    }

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
      assetName: chosenAsset?.name || '',
      assetSize: chosenAsset?.size || 0,
      downloadUrl: chosenAsset?.browser_download_url || '',
      updateMode,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      error: err && err.message ? err.message : 'Güncelleme kontrolü başarısız oldu.',
    };
  }
});

// IPC: True in-app OTA update (hot-swaps app.asar OR updates portable / silent setup /S without wizard!)
ipcMain.handle('kp:download-and-install-update', async (event, downloadUrl, fileName) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Otomatik kurulum yalnızca Windows üzerinde çalışır.' };
  }
  if (!isAllowedUpdateHost(downloadUrl)) {
    return { ok: false, error: 'Geçersiz güncelleme bağlantısı.' };
  }
  const rawName = path.basename(String(fileName || 'Kurulum-Pro-Update.zip')).replace(/[^A-Za-z0-9._-]/g, '_');
  const lower = rawName.toLowerCase();
  const isZip = lower.endsWith('.zip');
  const isExe = lower.endsWith('.exe');
  if (!isZip && !isExe) {
    return { ok: false, error: 'Geçersiz güncelleme paketi biçimi (.zip veya .exe bekleniyor).' };
  }

  const workDir = path.join(os.tmpdir(), 'kurulum-pro-selfupdate');
  try {
    fs.mkdirSync(workDir, { recursive: true });
  } catch {}

  const destPath = path.join(workDir, rawName);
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
    if (stat.size < 1024 * 80) {
      fs.unlink(destPath, () => {});
      throw new Error('İndirilen güncelleme paketi eksik veya bozuk görünüyor.');
    }

    const psExe = resolvePowerShellExe();
    const pid = process.pid;

    if (isZip) {
      // Mode 1: Pure In-App OTA app.asar swap (zero setup wizard, zero .exe launch!)
      const targetAsar = path.join(process.resourcesPath || '', 'app.asar');
      if (!fs.existsSync(targetAsar)) {
        throw new Error('Bu kurulum biçiminde yerinde app.asar paketi bulunamadı.');
      }
      sendProgress({ stage: 'applying', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
      const extractDir = path.join(workDir, 'extracted');
      try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
      fs.mkdirSync(extractDir, { recursive: true });

      const expandRes = await runCommandAsync(
        psExe,
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          'Expand-Archive -LiteralPath $env:KP_ZIP -DestinationPath $env:KP_DEST -Force',
        ],
        60000,
        { KP_ZIP: destPath, KP_DEST: extractDir }
      );
      const newAsar = path.join(extractDir, 'app.asar');
      if (!expandRes.ok || !fs.existsSync(newAsar) || fs.statSync(newAsar).size < 1024 * 50) {
        throw new Error('Güncelleme arşivi doğrulanamadı.');
      }

      const relaunchExe = process.execPath;
      const scriptPath = path.join(workDir, 'apply-ota.ps1');
      const psApply = [
        `$targetPid = ${pid}`,
        `$src = $env:KP_NEW_ASAR`,
        `$dst = $env:KP_TARGET_ASAR`,
        `$exe = $env:KP_RELAUNCH_EXE`,
        `try { Wait-Process -Id $targetPid -Timeout 15 -ErrorAction SilentlyContinue } catch {}`,
        `Start-Sleep -Milliseconds 350`,
        `$copied = $false`,
        `for ($i = 0; $i -lt 15; $i++) {`,
        `  try { Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop; $copied = $true; break } catch { Start-Sleep -Milliseconds 350 }`,
        `}`,
        `if ($copied) { Start-Process -FilePath $exe }`,
      ].join('\r\n');
      fs.writeFileSync(scriptPath, psApply, 'utf8');

      sendProgress({ stage: 'launching', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
      const child = spawn(
        psExe,
        ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
          env: {
            ...buildSafeEnv(),
            KP_NEW_ASAR: newAsar,
            KP_TARGET_ASAR: targetAsar,
            KP_RELAUNCH_EXE: relaunchExe,
          },
        }
      );
      child.unref();
      setTimeout(() => app.quit(), 450);
      return { ok: true };
    }

    const portableTarget = process.env.PORTABLE_EXECUTABLE_FILE || '';
    const isPortableSelfReplace = Boolean(portableTarget) && /portable/i.test(rawName);
    const scriptPath = path.join(workDir, 'apply-update.ps1');

    if (isPortableSelfReplace) {
      // Mode 2: Portable EXE in-place swap + immediate relaunch
      sendProgress({ stage: 'applying', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
      const psPortable = [
        `$targetPid = ${pid}`,
        `$src = $env:KP_NEW_EXE`,
        `$dst = $env:KP_PORTABLE_EXE`,
        `try { Wait-Process -Id $targetPid -Timeout 15 -ErrorAction SilentlyContinue } catch {}`,
        `Start-Sleep -Milliseconds 400`,
        `for ($i = 0; $i -lt 15; $i++) {`,
        `  try { Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop; Start-Process -FilePath $dst; break } catch { Start-Sleep -Milliseconds 350 }`,
        `}`,
      ].join('\r\n');
      fs.writeFileSync(scriptPath, psPortable, 'utf8');

      sendProgress({ stage: 'launching', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
      const child = spawn(
        psExe,
        ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
          env: {
            ...buildSafeEnv(),
            KP_NEW_EXE: destPath,
            KP_PORTABLE_EXE: portableTarget,
          },
        }
      );
      child.unref();
      setTimeout(() => app.quit(), 450);
      return { ok: true };
    }

    // Mode 3: Fallback silent NSIS update (/S flag -> zero wizard UI) + automatic relaunch
    sendProgress({ stage: 'applying', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
    const psSilent = [
      `$targetPid = ${pid}`,
      `$setup = $env:KP_SETUP_EXE`,
      `$relaunch = $env:KP_RELAUNCH_EXE`,
      `try { Wait-Process -Id $targetPid -Timeout 15 -ErrorAction SilentlyContinue } catch {}`,
      `Start-Sleep -Milliseconds 350`,
      `$p = Start-Process -FilePath $setup -ArgumentList '/S' -PassThru -Wait`,
      `if ($relaunch -and (Test-Path -LiteralPath $relaunch)) { Start-Process -FilePath $relaunch }`,
    ].join('\r\n');
    fs.writeFileSync(scriptPath, psSilent, 'utf8');

    sendProgress({ stage: 'launching', percent: 100, receivedBytes: stat.size, totalBytes: stat.size });
    const child = spawn(
      psExe,
      ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...buildSafeEnv(),
          KP_SETUP_EXE: destPath,
          KP_RELAUNCH_EXE: process.execPath,
        },
      }
    );
    child.unref();
    setTimeout(() => app.quit(), 450);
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
  const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8;\n${command}`;
  return runCommandAsync(
    psExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', wrapped],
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

const allowedUninstallRecords = new Map();
let lastExportedDriverFolder = null;

async function fetchRegistryUninstallList() {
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
        $uninst = [string]$_.UninstallString;
        $quiet = [string]$_.QuietUninstallString;
        if (-not [string]::IsNullOrWhiteSpace($name) -and -not $_.SystemComponent -and (-not [string]::IsNullOrWhiteSpace($uninst) -or -not [string]::IsNullOrWhiteSpace($quiet))) {
          $key = $name.Trim().ToLower();
          if (-not $seen.ContainsKey($key)) {
            $seen[$key] = $true;
            $sizeKb = 0;
            if ($_.EstimatedSize) { $sizeKb = [int64]$_.EstimatedSize }
            $primaryCmd = if (-not [string]::IsNullOrWhiteSpace($uninst)) { $uninst.Trim() } else { $quiet.Trim() };
            $list += [pscustomobject]@{
              name = $name.Trim();
              publisher = [string]$_.Publisher;
              version = [string]$_.DisplayVersion;
              sizeMb = [math]::Round($sizeKb / 1024, 1);
              uninstallString = $primaryCmd;
              quietUninstallString = $quiet.Trim();
              psChildName = [string]$_.PSChildName;
              windowsInstaller = [bool]($_.WindowsInstaller -eq 1);
              installDate = [string]$_.InstallDate;
              hasQuiet = (-not [string]::IsNullOrWhiteSpace($quiet) -or ($_.WindowsInstaller -eq 1));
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
    allowedUninstallRecords.clear();
    const publicApps = [];
    for (const item of arr) {
      if (item && typeof item.uninstallString === 'string' && item.uninstallString.trim()) {
        const key = item.uninstallString.trim();
        allowedUninstallRecords.set(key, {
          name: String(item.name || ''),
          uninstallString: key,
          quietUninstallString: String(item.quietUninstallString || '').trim(),
          psChildName: String(item.psChildName || '').trim(),
          windowsInstaller: Boolean(item.windowsInstaller),
        });
        publicApps.push({
          name: String(item.name || ''),
          publisher: String(item.publisher || ''),
          version: String(item.version || ''),
          sizeMb: Number(item.sizeMb) || 0,
          uninstallString: key,
          installDate: String(item.installDate || ''),
          hasQuiet: Boolean(item.hasQuiet),
        });
      }
    }
    return { ok: true, apps: publicApps };
  } catch {
    return { ok: true, apps: [] };
  }
}

function parseWindowsCommandLine(rawCmd, preferSilent = false, record = null) {
  const expanded = String(rawCmd || '')
    .trim()
    .replace(/%([^%]+)%/g, (_m, varName) => {
      const foundKey = Object.keys(process.env).find(
        (k) => k.toLowerCase() === String(varName).toLowerCase()
      );
      return foundKey ? process.env[foundKey] || '' : '';
    });

  // Case 1: MSI package (either explicit msiexec or WindowsInstaller flag + {GUID})
  const guidSource = `${expanded} ${record?.psChildName || ''}`;
  const guidMatch = guidSource.match(/\{[0-9A-Fa-f-]{36}\}/);
  if ((/msiexec/i.test(expanded) || record?.windowsInstaller) && guidMatch) {
    const guid = guidMatch[0];
    return {
      exe: resolveSystemExe('msiexec.exe'),
      argsString: preferSilent ? `/x ${guid} /qn /norestart` : `/x ${guid} /qb`,
    };
  }

  // Case 2: Quoted executable path ("C:\Program Files\App\unins000.exe" /SILENT)
  if (expanded.startsWith('"')) {
    const endQuote = expanded.indexOf('"', 1);
    if (endQuote > 1) {
      const exe = expanded.slice(1, endQuote).trim();
      const rest = expanded.slice(endQuote + 1).trim();
      return { exe, argsString: rest };
    }
  }

  // Case 3: Unquoted executable path with or without spaces (C:\Program Files (x86)\...\uninst.exe /S)
  const exeRegex = /\.exe(?=\s|$)/gi;
  let m;
  let bestSplit = null;
  while ((m = exeRegex.exec(expanded)) !== null) {
    const endIdx = m.index + 4;
    const candidateExe = expanded.slice(0, endIdx).trim();
    if (fs.existsSync(candidateExe)) {
      bestSplit = {
        exe: candidateExe,
        argsString: expanded.slice(endIdx).trim(),
      };
      break;
    }
    if (!bestSplit) {
      bestSplit = {
        exe: candidateExe,
        argsString: expanded.slice(endIdx).trim(),
      };
    }
  }
  if (bestSplit) return bestSplit;

  // Fallback split on first whitespace
  const firstSpace = expanded.search(/\s/);
  if (firstSpace > 0) {
    return {
      exe: expanded.slice(0, firstSpace).trim(),
      argsString: expanded.slice(firstSpace + 1).trim(),
    };
  }
  return { exe: expanded, argsString: '' };
}

function runStartProcessPowerShell(exePath, argsString, elevate = false, timeoutMs = 240000) {
  const psExe = resolvePowerShellExe();
  const ps = `
    $ErrorActionPreference = 'Stop';
    $exe = $env:KP_UNINST_EXE;
    $argStr = $env:KP_UNINST_ARGS;
    if (-not $exe) { throw 'Kaldırma yürütülebilir dosyası boş.' }
    $params = @{
      FilePath = $exe;
      Wait = $true;
      PassThru = $true;
    };
    if (-not [string]::IsNullOrWhiteSpace($argStr)) {
      $params['ArgumentList'] = $argStr;
    }
    ${elevate ? "$params['Verb'] = 'RunAs';" : ''}
    $p = Start-Process @params;
    exit $p.ExitCode
  `;
  return runCommandAsync(
    psExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    timeoutMs,
    {
      KP_UNINST_EXE: exePath,
      KP_UNINST_ARGS: argsString || '',
    }
  );
}

// IPC: List installed Windows programs from Registry Uninstall keys
ipcMain.handle('kp:list-installed-apps', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yüklü program yöneticisi yalnızca Windows üzerinde çalışır.', apps: [] };
  }
  return fetchRegistryUninstallList();
});

// IPC: Launch app uninstaller reliably (parses quoted/unquoted paths, MSI, QuietUninstallString & UAC RunAs fallback)
ipcMain.handle('kp:uninstall-app', async (_event, uninstallString, preferSilent = false) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  if (typeof uninstallString !== 'string' || !uninstallString.trim()) {
    return { ok: false, error: 'Geçersiz kaldırma komutu.' };
  }
  const raw = uninstallString.trim();
  if (!allowedUninstallRecords.has(raw)) {
    await fetchRegistryUninstallList();
  }
  const record = allowedUninstallRecords.get(raw);
  if (!record) {
    return { ok: false, error: 'Yalnızca Windows Kayıt Defterinde kayıtlı kaldırma komutları çalıştırılabilir.' };
  }

  const chosenCmd =
    preferSilent && record.quietUninstallString ? record.quietUninstallString : record.uninstallString;
  const parsed = parseWindowsCommandLine(chosenCmd, Boolean(preferSilent), record);

  if (!parsed.exe) {
    return { ok: false, error: 'Kaldırma dosyası çözümlenemedi. "WinGet ile Kaldır" seçeneğini deneyin.' };
  }
  if (path.isAbsolute(parsed.exe) && !fs.existsSync(parsed.exe)) {
    return {
      ok: false,
      error: `Kaldırma dosyası diskte bulunamadı (${path.basename(parsed.exe)}). "WinGet ile Kaldır" seçeneğini deneyin.`,
    };
  }

  let res = await runStartProcessPowerShell(parsed.exe, parsed.argsString, false, 240000);
  if (!res.ok) {
    const errText = `${res.stderr || ''}\n${res.stdout || ''}`;
    if (
      res.code === 740 ||
      /elevation|requires elevation|yönetici|yetki|requested operation requires|eacces/i.test(errText)
    ) {
      res = await runStartProcessPowerShell(parsed.exe, parsed.argsString, true, 240000);
    }
  }

  // Exit codes 0 or 3010 (restart required) mean success
  if (res.ok || res.code === 3010) {
    return { ok: true, rebootRequired: res.code === 3010 };
  }
  if (res.code === 1602 || res.code === 1223) {
    return { ok: false, error: 'Kaldırma işlemi kullanıcı tarafından iptal edildi.' };
  }
  return {
    ok: false,
    error: res.stderr || `Kaldırma başarısız (Kod ${res.code}). "WinGet ile Kaldır" seçeneğini deneyebilirsiniz.`,
  };
});

// IPC: Uninstall application cleanly via Winget fallback (great for Store/MSIX/broken Registry entries)
ipcMain.handle('kp:uninstall-winget', async (_event, appName) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Yalnızca Windows üzerinde çalışır.' };
  }
  const cleanName = String(appName || '').replace(/[\r\n\0`$|;&<>"]/g, ' ').trim();
  if (!cleanName || cleanName.length > 160) {
    return { ok: false, error: 'Geçersiz uygulama adı.' };
  }

  const baseArgs = [
    'uninstall',
    '--name',
    cleanName,
    '--exact',
    '--disable-interactivity',
    '--accept-source-agreements',
  ];
  let res = await runWingetCommand(baseArgs, 240000);
  if (res.wingetMissing) {
    return { ok: false, wingetMissing: true, error: res.stderr };
  }
  let combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  if (!res.ok && /no installed package found/i.test(combined)) {
    const looseArgs = [
      'uninstall',
      '--name',
      cleanName,
      '--disable-interactivity',
      '--accept-source-agreements',
    ];
    res = await runWingetCommand(looseArgs, 240000);
    combined = `${res.stdout || ''}\n${res.stderr || ''}`;
  }
  if (
    !res.ok &&
    (res.code === -1978335190 ||
      res.code === 740 ||
      /elevation|administrator|yönetici|access is denied|0x8a150108/i.test(combined))
  ) {
    res = await runWingetWithElevation(baseArgs, 240000);
  }
  return {
    ok: res.ok,
    error: res.ok ? undefined : stripAnsiAndSpinners(res.stderr || res.stdout) || 'WinGet üzerinden kaldırılamadı.',
  };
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
  const res = await runCommandAsync(resolveSystemExe('pnputil.exe'), ['/export-driver', '*', dest], 300000);
  if (!res.ok) {
    return { ok: false, error: res.stderr || res.stdout || 'Sürücü yedekleme başarısız (Yönetici izni gerekir).' };
  }
  lastExportedDriverFolder = path.resolve(dest);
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
  const res = await runCommandAsync(resolveSystemExe('pnputil.exe'), ['/add-driver', srcPattern, '/subdirs', '/install'], 300000);
  return {
    ok: res.ok,
    folder: picked.filePaths[0],
    output: res.stdout,
    error: res.ok ? undefined : res.stderr || res.stdout || 'Geri yükleme başarısız (Yönetici izni gerekir).',
  };
});

// IPC: List saved Wi-Fi profiles and passwords (netsh UTF-8 safe)
ipcMain.handle('kp:get-wifi-profiles', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Wi-Fi yedekleme yalnızca Windows üzerinde çalışır.', profiles: [] };
  }
  const psExe = resolvePowerShellExe();
  const ps = `
    chcp 65001 > $null;
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8;
    $OutputEncoding = [System.Text.Encoding]::UTF8;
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

// IPC: Generate and parse Windows battery health report (English & Turkish Windows)
ipcMain.handle('kp:get-battery-report', async () => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Pil raporu yalnızca Windows üzerinde çalışır.' };
  }
  const reportPath = path.join(os.tmpdir(), 'kurulum-pro-battery-report.html');
  const res = await runCommandAsync(resolveSystemExe('powercfg.exe'), ['/batteryreport', '/output', reportPath], 20000);
  if (!res.ok || !fs.existsSync(reportPath)) {
    return { ok: false, hasBattery: false, error: 'Bu cihazda pil algılanmadı veya rapor oluşturulamadı.' };
  }
  try {
    const html = fs.readFileSync(reportPath, 'utf8');
    const designMatch = html.match(/(?:DESIGN CAPACITY|TASARIM KAPASİTESİ|TASARIM KAPASITESI)[^0-9]*([0-9,.\s]+)\s*mWh/i);
    const fullMatch = html.match(/(?:FULL CHARGE CAPACITY|TAM ŞARJ KAPASİTESİ|TAM SARJ KAPASITESI)[^0-9]*([0-9,.\s]+)\s*mWh/i);
    const cycleMatch = html.match(/(?:CYCLE COUNT|DÖNGÜ SAYISI|DONGU SAYISI)[^0-9]*([0-9,.\s]+)/i);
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
  const inTmp = resolved.startsWith(tmpDir + path.sep);
  const isExportedDriverDir =
    Boolean(lastExportedDriverFolder) && resolved === lastExportedDriverFolder;
  if (!inTmp && !isExportedDriverDir) {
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
