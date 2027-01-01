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
  motherboard: string | null;
  biosVersion: string | null;
  disks: NativeDiskInfo[];
}

export interface NativeCommandResult {
  ok: boolean;
  code: number;
  stdout: string;
  stderr: string;
}

export interface WingetUpdatesCheckResult {
  ok: boolean;
  error?: string;
  items: WingetUpgradeItem[];
  rawOutput?: string;
}

export interface KurulumNativeBridge {
  isDesktop: boolean;
  platform: string;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  getSystemSpecs: () => Promise<NativeSystemSpecs>;
  getAppVersion: () => Promise<string>;
  installWinget: (wingetId: string) => Promise<NativeCommandResult>;
  upgradeWinget: (wingetId: string) => Promise<NativeCommandResult>;
  upgradeAllWinget: () => Promise<NativeCommandResult>;
  checkWingetUpdates: () => Promise<WingetUpdatesCheckResult>;
  checkAppUpdate: (repoSlug: string) => Promise<AppUpdateInfo>;
  downloadAndInstallUpdate: (
    downloadUrl: string,
    fileName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress: (callback: (payload: UpdateProgressPayload) => void) => () => void;
  runPowerShell: (command: string) => Promise<NativeCommandResult>;
  pickAndScanFolder: () => Promise<FolderScanResult | null>;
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
