const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kurulumNative', {
  isDesktop: true,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('kp:open-external', url),
  getSystemSpecs: () => ipcRenderer.invoke('kp:get-system-specs'),
  installWinget: (wingetId) => ipcRenderer.invoke('kp:install-winget', wingetId),
  runPowerShell: (command) => ipcRenderer.invoke('kp:run-powershell', command),
  pickAndScanFolder: () => ipcRenderer.invoke('kp:pick-and-scan-folder'),
});
