import type {
  AppUpdateInfo,
  FolderScanResult,
  UpdateProgressPayload,
  WingetUpgradeItem,
} from '../types';

export interface NativeDiskInfo {
  FriendlyName?: string;
  MediaType?: string;
  HealthStatus?: string;
  SizeGB?: number;
}

export interface NativeLogicalDrive {
  letter: string;
  label: string;
  totalGb: number;
  freeGb: number;
  usedGb: number;
  usedPercent: number;
}

export interface NativeLiveMetrics {
  cpuPercent: number;
  totalRamGb: number;
  usedRamGb: number;
  ramPercent: number;
  uptimeHours: number;
  drives: NativeLogicalDrive[];
  timestamp: number;
}

export interface NativeSystemSpecs {
  hostname: string;
  platform: string;
  arch: string;
  osRelease: string;
  osVersion: string;
  cpuModel: string;
  cpuThreads: number;
  totalRamGb: number;
  freeRamGb: number;
  uptimeHours: number;
  gpuName: string | null;
  gpuDriverVersion?: string | null;
  motherboard: string | null;
  systemModel?: string | null;
  biosVersion: string | null;
  biosDate?: string | null;
  biosMode?: string | null;
  secureBoot?: string | null;
  tpmStatus?: string | null;
  ramSummary?: string | null;
  windowsDisplayVersion?: string | null;
  windowsBuild?: string | null;
  installDateIso?: string | null;
  lastBootIso?: string | null;
  licenseStatus?: string | null;
  powerPlan?: string | null;
  disks: NativeDiskInfo[];
}

export interface NativeStartupItem {
  name: string;
  command: string;
  scope: 'HKCU' | 'HKLM';
  enabled: boolean;
}

export interface NativeCleanupTarget {
  id: string;
  name: string;
  description: string;
  requiresAdmin: boolean;
  sizeBytes: number;
  fileCount: number;
}

export interface NativeServiceInfo {
  name: string;
  displayName: string;
  status: string;
  startType: string;
}

export interface NativePerformanceState {
  activePlan: string;
  gameMode: boolean;
  gameDvrOff: boolean;
  hagsEnabled: boolean;
  mouseAccelOff: boolean;
  services: NativeServiceInfo[];
}

export interface NativePingResult {
  host: string;
  label: string;
  ok: boolean;
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
}

export interface NativeInstalledApp {
  name: string;
  publisher: string;
  version: string;
  sizeMb: number;
  uninstallString: string;
  installDate: string;
  hasQuiet?: boolean;
}

export interface WingetSearchResultItem {
  name: string;
  id: string;
  version: string;
  source: string;
}

export interface NativeWifiProfile {
  ssid: string;
  password: string;
  auth: string;
}

export interface NativeBatteryReport {
  ok: boolean;
  hasBattery?: boolean;
  designMwh?: number;
  fullMwh?: number;
  cycleCount?: number | null;
  healthPercent?: number | null;
  reportPath?: string;
  error?: string;
}

export interface NativeSystemErrorEvent {
  time: string;
  level: string;
  source: string;
  eventId: number;
  message: string;
}

export interface NativeCommandResult {
  ok: boolean;
  code: number;
  wingetMissing?: boolean;
  stdout: string;
  stderr: string;
}

export interface WingetUpdatesCheckResult {
  ok: boolean;
  wingetMissing?: boolean;
  error?: string;
  items: WingetUpgradeItem[];
  rawOutput?: string;
}

export interface KurulumNativeBridge {
  isDesktop: boolean;
  platform: string;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  getSystemSpecs: () => Promise<NativeSystemSpecs>;
  getLiveMetrics: () => Promise<NativeLiveMetrics>;
  getAppVersion: () => Promise<string>;
  installWinget: (wingetId: string) => Promise<NativeCommandResult & { alreadyInstalled?: boolean }>;
  installWingetCli: () => Promise<{ ok: boolean; method?: string; error?: string }>;
  repairWingetSource: () => Promise<{ ok: boolean; wingetMissing?: boolean; error?: string }>;
  searchWinget: (query: string) => Promise<{ ok: boolean; wingetMissing?: boolean; error?: string; items: WingetSearchResultItem[] }>;
  upgradeWinget: (wingetId: string) => Promise<NativeCommandResult>;
  upgradeAllWinget: () => Promise<NativeCommandResult>;
  listInstalledWinget: () => Promise<{ ok: boolean; wingetMissing?: boolean; error?: string; ids: string[] }>;
  checkWingetUpdates: () => Promise<WingetUpdatesCheckResult>;
  getStartupItems: () => Promise<{ ok: boolean; error?: string; items: NativeStartupItem[] }>;
  toggleStartupItem: (
    name: string,
    scope: 'HKCU' | 'HKLM',
    enable: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  checkAppUpdate: (repoSlug: string) => Promise<AppUpdateInfo>;
  downloadAndInstallUpdate: (
    downloadUrl: string,
    fileName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress: (callback: (payload: UpdateProgressPayload) => void) => () => void;
  runPowerShell: (command: string) => Promise<NativeCommandResult>;
  pickAndScanFolder: () => Promise<FolderScanResult | null>;
  scanCleanupTargets: () => Promise<{ ok: boolean; error?: string; targets: NativeCleanupTarget[] }>;
  cleanTargets: (targetIds: string[]) => Promise<{
    ok: boolean;
    error?: string;
    freedBytes: number;
    results: { id: string; ok: boolean; freedBytes: number }[];
  }>;
  getPerformanceState: () => Promise<{ ok: boolean; error?: string; state?: NativePerformanceState }>;
  setServiceMode: (
    serviceName: string,
    action: 'disable' | 'enable' | 'manual'
  ) => Promise<{ ok: boolean; error?: string }>;
  runPingTest: () => Promise<{ ok: boolean; error?: string; results: NativePingResult[] }>;
  listInstalledApps: () => Promise<{ ok: boolean; error?: string; apps: NativeInstalledApp[] }>;
  uninstallApp: (
    uninstallString: string,
    preferSilent?: boolean
  ) => Promise<{ ok: boolean; rebootRequired?: boolean; error?: string }>;
  uninstallWinget: (appName: string) => Promise<{ ok: boolean; wingetMissing?: boolean; error?: string }>;
  exportDrivers: () => Promise<{ ok: boolean; canceled?: boolean; folder?: string; output?: string; error?: string }>;
  restoreDrivers: () => Promise<{ ok: boolean; canceled?: boolean; folder?: string; output?: string; error?: string }>;
  getWifiProfiles: () => Promise<{ ok: boolean; error?: string; profiles: NativeWifiProfile[] }>;
  getBatteryReport: () => Promise<NativeBatteryReport>;
  openPath: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  getRecentErrors: () => Promise<{ ok: boolean; error?: string; events: NativeSystemErrorEvent[] }>;
  completeWizardAndLaunch?: () => Promise<{ ok: boolean }>;
  openWizardWindow?: () => Promise<{ ok: boolean }>;
  onWizardApplied?: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    kurulumNative?: KurulumNativeBridge;
  }
}

export function getNativeBridge(): KurulumNativeBridge | null {
  if (typeof window !== 'undefined' && window.kurulumNative?.isDesktop) {
    return window.kurulumNative;
  }
  return null;
}

export function isDesktopApp(): boolean {
  return getNativeBridge() !== null;
}
