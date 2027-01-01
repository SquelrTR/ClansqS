export type NavSection =
  | 'overview'
  | 'apps'
  | 'drivers'
  | 'system'
  | 'performance'
  | 'maintenance'
  | 'diagnostics'
  | 'cleaner'
  | 'updates'
  | 'checklist';

export type ItemKind = 'app' | 'driver';

export type AppCategory =
  | 'Tarayıcı'
  | 'İletişim'
  | 'Geliştirme'
  | 'Medya'
  | 'Yardımcı'
  | 'Oyun'
  | 'Ofis';

export type DriverCategory =
  | 'Ekran Kartı'
  | 'Chipset & Anakart'
  | 'Ses & Ağ'
  | 'Çevre Birimleri'
  | 'Çalışma Zamanı';

export type ItemCategory = AppCategory | DriverCategory;

export type UsageMode = 'gamer' | 'office' | 'home' | 'pro';

export type LicenseKind =
  | 'Ücretsiz / Açık Kaynak'
  | 'Freemium / Ücretsiz Sürüm'
  | 'Lisanslı / Ticari';

export interface CatalogItem {
  id: string;
  name: string;
  publisher: string;
  kind: ItemKind;
  category: ItemCategory;
  description: string;
  officialUrl: string;
  wingetId?: string;
  versionNote?: string;
  licenseType?: LicenseKind;
  recommended?: boolean;
  isCustom?: boolean;
}

export interface PresetPack {
  id: string;
  title: string;
  subtitle: string;
  itemIds: string[];
  tweakIds: string[];
  isCustom?: boolean;
}

export type ChecklistGroup =
  | 'BIOS & Donanım'
  | 'Windows Kurulum'
  | 'Sürücü & Güvenlik'
  | 'Son Dokunuşlar';

export interface ChecklistItem {
  id: string;
  title: string;
  group: ChecklistGroup;
  detail: string;
  isCustom?: boolean;
}

export interface DnsPreset {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  note: string;
  powershellCommand: string;
}

export type TweakGroup = 'Temizlik' | 'Performans' | 'Gizlilik' | 'Sistem';

export type RiskLevel = 'Güvenli' | 'Dikkatli';

export interface OptimizationTweak {
  id: string;
  title: string;
  group: TweakGroup;
  description: string;
  impact: string;
  risk: RiskLevel;
  powershellCommand: string;
  requiresAdmin: boolean;
}

export interface AnalyzedFileEntry {
  name: string;
  path: string;
  size: number;
  extension: string;
  lastModified: number;
}

export interface FolderScanResult {
  folderName: string;
  totalFiles: number;
  totalSize: number;
  largestFiles: AnalyzedFileEntry[];
  extensionBreakdown: { ext: string; size: number; count: number }[];
  duplicateGroups: { signature: string; name: string; count: number; wastedSize: number; paths: string[] }[];
  scannedAt: number;
}

export interface SystemSnapshot {
  platform: string;
  osGuess: string;
  architecture: string;
  browserName: string;
  cpuThreads: number;
  memoryGb: number | null;
  gpuVendor: string;
  gpuRenderer: string;
  screenWidth: number;
  screenHeight: number;
  availWidth: number;
  availHeight: number;
  colorDepth: number;
  devicePixelRatio: number;
  hdrSupported: boolean;
  colorGamut: string;
  language: string;
  timezone: string;
  online: boolean;
  networkType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  storageQuotaGb: number | null;
  storageUsageMb: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  touchPoints: number;
}

export interface WingetUpgradeItem {
  name: string;
  id: string;
  currentVersion: string;
  availableVersion: string;
  source: string;
}

export interface AppUpdateInfo {
  ok: boolean;
  error?: string;
  currentVersion: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  htmlUrl?: string;
  assetName?: string;
  assetSize?: number;
  downloadUrl?: string;
  updateMode?: 'in-app' | 'portable' | 'silent-setup';
}

export interface UpdateProgressPayload {
  stage: 'downloading' | 'verifying' | 'applying' | 'launching' | 'error';
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  message?: string;
}
