const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kurulumNative', {
  isDesktop: true,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('kp:open-external', url),
  getSystemSpecs: () => ipcRenderer.invoke('kp:get-system-specs'),
  getAppVersion: () => ipcRenderer.invoke('kp:get-app-version'),
  installWinget: (wingetId) => ipcRenderer.invoke('kp:install-winget', wingetId),
  upgradeWinget: (wingetId) => ipcRenderer.invoke('kp:upgrade-winget', wingetId),
  upgradeAllWinget: () => ipcRenderer.invoke('kp:upgrade-all-winget'),
  checkWingetUpdates: () => ipcRenderer.invoke('kp:check-winget-updates'),
  checkAppUpdate: (repoSlug) => ipcRenderer.invoke('kp:check-app-update', repoSlug),
  downloadAndInstallUpdate: (downloadUrl, fileName) =>
    ipcRenderer.invoke('kp:download-and-install-update', downloadUrl, fileName),
  onUpdateProgress: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('kp:update-progress', handler);
    return () => ipcRenderer.removeListener('kp:update-progress', handler);
  },
  runPowerShell: (command) => ipcRenderer.invoke('kp:run-powershell', command),
  pickAndScanFolder: () => ipcRenderer.invoke('kp:pick-and-scan-folder'),
});
