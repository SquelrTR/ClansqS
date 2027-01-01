import type { SystemSnapshot } from '../types';

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
  };
  userAgentData?: {
    platform?: string;
    brands?: { brand: string; version: string }[];
    getHighEntropyValues?: (hints: string[]) => Promise<{
      architecture?: string;
      platform?: string;
      platformVersion?: string;
    }>;
  };
  getBattery?: () => Promise<{
    level: number;
    charging: boolean;
  }>;
}

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 100 || exp === 0 ? value.toFixed(0) : value.toFixed(value >= 10 ? 1 : 2)} ${units[exp]}`;
}

function detectBrowserName(ua: string, nav: NavigatorExtended): string {
  const brands = nav.userAgentData?.brands;
  if (brands && brands.length > 0) {
    const preferred = brands.find((b) =>
      /Edge|Opera|Brave|Vivaldi|Chrome|Chromium/i.test(b.brand)
    );
    if (preferred) {
      return `${preferred.brand.replace('Microsoft Edge', 'Edge').replace('Google Chrome', 'Chrome')} ${preferred.version}`;
    }
  }
  if (/Edg\/(\d+)/.test(ua)) return `Microsoft Edge ${ua.match(/Edg\/(\d+)/)?.[1] ?? ''}`;
  if (/OPR\/(\d+)/.test(ua)) return `Opera ${ua.match(/OPR\/(\d+)/)?.[1] ?? ''}`;
  if (/Firefox\/(\d+)/.test(ua)) return `Firefox ${ua.match(/Firefox\/(\d+)/)?.[1] ?? ''}`;
  if (/Chrome\/(\d+)/.test(ua)) return `Chrome ${ua.match(/Chrome\/(\d+)/)?.[1] ?? ''}`;
  if (/Version\/(\d+).*Safari/.test(ua)) return `Safari ${ua.match(/Version\/(\d+)/)?.[1] ?? ''}`;
  return 'Web Tarayıcısı';
}

function guessOS(ua: string, platform: string): string {
  if (/Windows NT 10\.0/.test(ua)) return 'Windows 10 / 11';
  if (/Windows NT 6\.3/.test(ua)) return 'Windows 8.1';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua) && !/Android/.test(ua)) return 'Linux';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS / iPadOS';
  return platform || 'Bilinmiyor';
}

function readWebGLGpuInfo(): { vendor: string; renderer: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { vendor: 'Algılanamadı', renderer: 'WebGL kullanılamıyor' };
    }
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugExt) {
      return {
        vendor: String(gl.getParameter(gl.VENDOR) || 'Standart GPU'),
        renderer: String(gl.getParameter(gl.RENDERER) || 'Gizli / Sınırlandırılmış'),
      };
    }
    const vendor = String(gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL) || 'Bilinmiyor');
    const renderer = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || 'Bilinmiyor');
    return { vendor, renderer };
  } catch {
    return { vendor: 'Algılanamadı', renderer: 'Tarayıcı erişimi kısıtlı' };
  }
}

export async function collectSystemSnapshot(): Promise<SystemSnapshot> {
  const nav = navigator as NavigatorExtended;
  const ua = navigator.userAgent;

  let architecture = 'Bilinmiyor';
  let osGuess = guessOS(ua, navigator.platform);
  if (/x86_64|Win64|WOW64|x64|amd64/i.test(ua)) architecture = 'x64 (64-bit)';
  else if (/arm64|aarch64/i.test(ua)) architecture = 'ARM64';

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const high = await nav.userAgentData.getHighEntropyValues(['architecture', 'platformVersion']);
      if (high.architecture) {
        architecture = high.architecture === 'x86' ? 'x64 (64-bit)' : high.architecture.toUpperCase();
      }
      if (nav.userAgentData.platform === 'Windows' && high.platformVersion) {
        const major = parseInt(high.platformVersion.split('.')[0], 10);
        if (!Number.isNaN(major)) {
          osGuess = major >= 13 ? 'Windows 11' : 'Windows 10';
        }
      }
    } catch {
      // Fallback to UA string detection
    }
  }

  const gpu = readWebGLGpuInfo();

  let storageQuotaGb: number | null = null;
  let storageUsageMb: number | null = null;
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number') storageQuotaGb = est.quota / (1024 ** 3);
      if (typeof est.usage === 'number') storageUsageMb = est.usage / (1024 ** 2);
    } catch {
      // Ignore storage estimate denial
    }
  }

  let batteryLevel: number | null = null;
  let batteryCharging: boolean | null = null;
  if (nav.getBattery) {
    try {
      const bat = await nav.getBattery();
      batteryLevel = Math.round(bat.level * 100);
      batteryCharging = bat.charging;
    } catch {
      // Battery API unavailable
    }
  }

  const colorGamut = window.matchMedia('(color-gamut: rec2020)').matches
    ? 'Rec. 2020'
    : window.matchMedia('(color-gamut: p3)').matches
      ? 'Display P3'
      : 'sRGB';

  const hdrSupported = window.matchMedia('(dynamic-range: high)').matches;

  return {
    platform: nav.userAgentData?.platform || navigator.platform || 'Masaüstü',
    osGuess,
    architecture,
    browserName: detectBrowserName(ua, nav),
    cpuThreads: navigator.hardwareConcurrency || 0,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    gpuVendor: gpu.vendor,
    gpuRenderer: gpu.renderer,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    availWidth: window.screen.availWidth,
    availHeight: window.screen.availHeight,
    colorDepth: window.screen.colorDepth,
    devicePixelRatio: window.devicePixelRatio || 1,
    hdrSupported,
    colorGamut,
    language: navigator.language || 'tr-TR',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul',
    online: navigator.onLine,
    networkType: nav.connection?.effectiveType?.toUpperCase() ?? null,
    downlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    rttMs: typeof nav.connection?.rtt === 'number' ? nav.connection.rtt : null,
    storageQuotaGb,
    storageUsageMb,
    batteryLevel,
    batteryCharging,
    touchPoints: navigator.maxTouchPoints || 0,
  };
}

export function measureRefreshRate(durationMs = 900): Promise<number> {
  return new Promise((resolve) => {
    const deltas: number[] = [];
    let last = 0;
    const start = performance.now();

    function step(now: number) {
      if (last > 0) {
        const dt = now - last;
        if (dt > 2 && dt < 100) deltas.push(dt);
      }
      last = now;
      if (now - start < durationMs) {
        requestAnimationFrame(step);
      } else {
        if (deltas.length < 5) {
          resolve(60);
          return;
        }
        deltas.sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        const rawHz = 1000 / median;
        const standardRates = [60, 75, 90, 100, 120, 144, 165, 180, 240, 360];
        const snapped = standardRates.reduce((prev, curr) =>
          Math.abs(curr - rawHz) < Math.abs(prev - rawHz) ? curr : prev
        );
        resolve(Math.abs(snapped - rawHz) <= 6 ? snapped : Math.round(rawHz));
      }
    }

    requestAnimationFrame(step);
  });
}

export function formatSystemReportText(snap: SystemSnapshot, refreshHz: number | null): string {
  const lines = [
    'KURULUM PRO — SİSTEM ÖZETİ',
    '──────────────────────────',
    `İşletim Sistemi : ${snap.osGuess} (${snap.architecture})`,
    `Platform        : ${snap.platform}`,
    `Tarayıcı        : ${snap.browserName}`,
    `Mantıksal Çekirdek : ${snap.cpuThreads || 'Bilinmiyor'}`,
    `Tarayıcı RAM Bilgisi : ${snap.memoryGb ? `~${snap.memoryGb} GB (tarayıcı üst sınırı)` : 'Gizli'}`,
    `Ekran Kartı     : ${snap.gpuRenderer}`,
    `Çözünürlük      : ${snap.screenWidth} × ${snap.screenHeight} (${snap.devicePixelRatio.toFixed(2)}x ölçek)`,
    `Yenileme Hızı   : ${refreshHz ? `~${refreshHz} Hz` : 'Ölçülmedi'}`,
    `Renk Uzayı / HDR: ${snap.colorGamut} / ${snap.hdrSupported ? 'HDR Destekli' : 'SDR'}`,
    `Saat Dilimi     : ${snap.timezone}`,
    `Dil             : ${snap.language}`,
  ];
  if (snap.storageQuotaGb !== null) {
    lines.push(`Tarayıcı Kotası : ${snap.storageQuotaGb.toFixed(1)} GB`);
  }
  return lines.join('\n');
}

export const WINDOWS_DEEP_SPEC_COMMAND = `Get-ComputerInfo | Select-Object CsManufacturer,CsModel,OsName,OsDisplayVersion,OsVersion,OsBuildNumber,OsInstallDate,OsLastBootUpTime,BiosSMBIOSBIOSVersion,BiosReleaseDate; Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors; Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion; Get-CimInstance Win32_PhysicalMemory | Select-Object Manufacturer,Capacity,Speed; Get-PhysicalDisk | Select-Object FriendlyName,MediaType,Size,HealthStatus`;
