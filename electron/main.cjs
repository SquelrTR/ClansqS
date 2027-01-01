const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');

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
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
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
