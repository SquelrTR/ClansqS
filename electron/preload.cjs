const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kurulumNative', {
  isDesktop: true,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('kp:open-external', url),
  getSystemSpecs: () => ipcRenderer.invoke('kp:get-system-specs'),
  getLiveMetrics: () => ipcRenderer.invoke('kp:get-live-metrics'),
  getAppVersion: () => ipcRenderer.invoke('kp:get-app-version'),
  installWinget: (wingetId) => ipcRenderer.invoke('kp:install-winget', wingetId),
  installWingetCli: () => ipcRenderer.invoke('kp:install-winget-cli'),
  repairWingetSource: () => ipcRenderer.invoke('kp:repair-winget-source'),
  searchWinget: (query) => ipcRenderer.invoke('kp:search-winget', query),
  upgradeWinget: (wingetId) => ipcRenderer.invoke('kp:upgrade-winget', wingetId),
  upgradeAllWinget: () => ipcRenderer.invoke('kp:upgrade-all-winget'),
  listInstalledWinget: () => ipcRenderer.invoke('kp:list-installed-winget'),
  checkWingetUpdates: () => ipcRenderer.invoke('kp:check-winget-updates'),
  getStartupItems: () => ipcRenderer.invoke('kp:get-startup-items'),
  toggleStartupItem: (name, scope, enable) =>
    ipcRenderer.invoke('kp:toggle-startup-item', name, scope, enable),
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
  scanCleanupTargets: () => ipcRenderer.invoke('kp:scan-cleanup-targets'),
  cleanTargets: (targetIds) => ipcRenderer.invoke('kp:clean-targets', targetIds),
  getPerformanceState: () => ipcRenderer.invoke('kp:get-performance-state'),
  setServiceMode: (serviceName, action) => ipcRenderer.invoke('kp:set-service-mode', serviceName, action),
  runPingTest: () => ipcRenderer.invoke('kp:run-ping-test'),
  listInstalledApps: () => ipcRenderer.invoke('kp:list-installed-apps'),
  uninstallApp: (uninstallString, preferSilent) =>
    ipcRenderer.invoke('kp:uninstall-app', uninstallString, preferSilent),
  uninstallWinget: (appName) => ipcRenderer.invoke('kp:uninstall-winget', appName),
  exportDrivers: () => ipcRenderer.invoke('kp:export-drivers'),
  restoreDrivers: () => ipcRenderer.invoke('kp:restore-drivers'),
  getWifiProfiles: () => ipcRenderer.invoke('kp:get-wifi-profiles'),
  getBatteryReport: () => ipcRenderer.invoke('kp:get-battery-report'),
  openPath: (filePath) => ipcRenderer.invoke('kp:open-path', filePath),
  getRecentErrors: () => ipcRenderer.invoke('kp:get-recent-errors'),
  completeWizardAndLaunch: () => ipcRenderer.invoke('kp:complete-wizard-launch'),
  openWizardWindow: () => ipcRenderer.invoke('kp:open-wizard-window'),
  onWizardApplied: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('kp:wizard-applied', handler);
    return () => ipcRenderer.removeListener('kp:wizard-applied', handler);
  },
});
