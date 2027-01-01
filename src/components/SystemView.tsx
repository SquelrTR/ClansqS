import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  MemoryStick,
  RefreshCw,
} from 'lucide-react';
import type { SystemSnapshot } from '../types';
import {
  getNativeBridge,
  type NativeLiveMetrics,
  type NativeSystemSpecs,
} from '../utils/native';
import {
  collectSystemSnapshot,
  formatSystemReportText,
  measureRefreshRate,
  WINDOWS_DEEP_SPEC_COMMAND,
} from '../utils/system';
import { triggerFileDownload } from '../utils/scripts';
import archVisualImg from '../assets/images/visual_system_architecture_1798826065401.jpg';

const QUICK_WINDOWS_TOOLS = [
  { id: 'devmgmt', label: 'Aygıt Yöneticisi', target: 'devmgmt.msc' },
  { id: 'diskmgmt', label: 'Disk Yönetimi', target: 'diskmgmt.msc' },
  { id: 'taskmgr', label: 'Görev Yöneticisi', target: 'taskmgr.exe' },
  { id: 'services', label: 'Hizmetler', target: 'services.msc' },
  { id: 'powercfg', label: 'Güç Planı', target: 'powercfg.cpl' },
  { id: 'storage', label: 'Depolama Ayarları', target: 'ms-settings:storagesense' },
] as const;

function usageBarColor(pct: number): string {
  if (pct >= 90) return 'bg-[#ff453a]';
  if (pct >= 75) return 'bg-[#ff9f0a]';
  return 'bg-[#0a84ff]';
}

function usageTextColor(pct: number): string {
  if (pct >= 90) return 'text-[#ff453a]';
  if (pct >= 75) return 'text-[#ff9f0a]';
  return 'text-[#f5f5f7]';
}

interface SystemViewProps {
  onNotify: (msg: string) => void;
}

function formatTurkishDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDaysSince(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const days = Math.floor(ms / 86_400_000);
  if (days === 0) return 'Bugün kuruldu';
  if (days === 1) return 'Dün kuruldu (1 gün önce)';
  if (days < 30) return `${days} gün önce`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ay önce (${days} gün)`;
  const years = Math.floor(days / 365);
  const remMonths = Math.floor((days % 365) / 30);
  return remMonths > 0
    ? `${years} yıl ${remMonths} ay önce (${days} gün)`
    : `${years} yıl önce (${days} gün)`;
}

function formatNativeExtraReport(native: NativeSystemSpecs): string {
  const diskLines = native.disks.length
    ? native.disks.map(
        (d) =>
          `  - ${d.FriendlyName || 'Disk'} | ${d.SizeGB ?? '?'} GB | ${d.MediaType || '-'} | Sağlık: ${d.HealthStatus || '-'}`
      )
    : ['  - Algılanamadı'];
  const installDateFormatted = formatTurkishDateTime(native.installDateIso);
  const installAgo = formatDaysSince(native.installDateIso);
  const lastBootFormatted = formatTurkishDateTime(native.lastBootIso);

  return [
    '',
    '--- Windows Masaüstü Donanım ve Sistem Raporu ---',
    `Bilgisayar Adı: ${native.hostname}`,
    `Sistem Modeli: ${native.systemModel || 'Algılanamadı'}`,
    `İşletim Sistemi: ${native.osVersion} (${native.windowsDisplayVersion || native.osRelease} · ${native.arch})`,
    ...(native.windowsBuild ? [`Windows Derleme (Build): ${native.windowsBuild}`] : []),
    ...(installDateFormatted
      ? [`Son Format / Kurulum Tarihi: ${installDateFormatted}${installAgo ? ` (${installAgo})` : ''}`]
      : []),
    ...(lastBootFormatted ? [`Son Açılış Zamanı: ${lastBootFormatted}`] : []),
    `Çalışma Süresi: ${native.uptimeHours} saat`,
    ...(native.licenseStatus ? [`Windows Lisans Durumu: ${native.licenseStatus}`] : []),
    ...(native.powerPlan ? [`Aktif Güç Planı: ${native.powerPlan}`] : []),
    `İşlemci: ${native.cpuModel} (${native.cpuThreads} iş parçacığı)`,
    `Bellek (RAM): ${native.totalRamGb} GB Toplam · ${native.freeRamGb} GB Boş${native.ramSummary ? ` (${native.ramSummary})` : ''}`,
    `Ekran Kartı (Windows): ${native.gpuName || 'Algılanamadı'}${native.gpuDriverVersion ? ` · Sürücü: ${native.gpuDriverVersion}` : ''}`,
    `Anakart: ${native.motherboard || 'Algılanamadı'}`,
    `BIOS Sürümü: ${native.biosVersion || 'Algılanamadı'}${native.biosDate ? ` (${native.biosDate})` : ''}`,
    ...(native.biosMode
      ? [`Önyükleme & Güvenlik: ${native.biosMode} · Secure Boot: ${native.secureBoot || '-'} · TPM 2.0: ${native.tpmStatus || '-'}`]
      : []),
    'Fiziksel Diskler:',
    ...diskLines,
  ].join('\n');
}

export function SystemView({ onNotify }: SystemViewProps) {
  const nativeBridge = getNativeBridge();
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  const [nativeSpecs, setNativeSpecs] = useState<NativeSystemSpecs | null>(null);
  const [refreshHz, setRefreshHz] = useState<number | null>(null);
  const [measuringHz, setMeasuringHz] = useState(false);
  const [loading, setLoading] = useState(true);
  const [liveMetrics, setLiveMetrics] = useState<NativeLiveMetrics | null>(null);
  const [livePolling, setLivePolling] = useState(true);
  const [launchingToolId, setLaunchingToolId] = useState<string | null>(null);
  const [archImgOk, setArchImgOk] = useState(true);

  const fetchLiveMetrics = useCallback(async () => {
    if (!nativeBridge) return;
    try {
      const m = await nativeBridge.getLiveMetrics();
      setLiveMetrics(m);
    } catch {
      // ignore transient sampling errors
    }
  }, [nativeBridge]);

  useEffect(() => {
    if (!nativeBridge) return;
    fetchLiveMetrics();
    if (!livePolling) return;
    const timer = window.setInterval(() => {
      fetchLiveMetrics();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [nativeBridge, livePolling, fetchLiveMetrics]);

  async function handleLaunchWindowsTool(id: string, label: string, target: string) {
    if (!nativeBridge || launchingToolId) return;
    setLaunchingToolId(id);
    try {
      const res = await nativeBridge.runPowerShell(`Start-Process -FilePath '${target}'`);
      if (res.ok) {
        onNotify(`${label} açıldı.`);
      } else {
        onNotify(`${label} açılamadı.`);
      }
    } finally {
      setLaunchingToolId(null);
    }
  }

  async function scan() {
    setLoading(true);
    try {
      const [data, native] = await Promise.all([
        collectSystemSnapshot(),
        nativeBridge ? nativeBridge.getSystemSpecs().catch(() => null) : Promise.resolve(null),
      ]);
      setSnapshot(data);
      setNativeSpecs(native);
    } finally {
      setLoading(false);
    }
  }

  async function runRefreshTest() {
    setMeasuringHz(true);
    try {
      const hz = await measureRefreshRate(950);
      setRefreshHz(hz);
      onNotify(`Ekran yenileme hızı yaklaşık ${hz} Hz olarak ölçüldü.`);
    } finally {
      setMeasuringHz(false);
    }
  }

  useEffect(() => {
    scan();
    runRefreshTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buildFullReport(): string {
    if (!snapshot) return '';
    return (
      formatSystemReportText(snapshot, refreshHz) +
      (nativeSpecs ? formatNativeExtraReport(nativeSpecs) : '')
    );
  }

  async function handleCopyReport() {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(buildFullReport());
      onNotify('Sistem özeti panoya kopyalandı.');
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  function handleDownloadReport() {
    if (!snapshot) return;
    triggerFileDownload('sistem-ozeti.txt', buildFullReport());
    onNotify('sistem-ozeti.txt indirildi.');
  }

  async function handleCopyPsCommand() {
    try {
      await navigator.clipboard.writeText(WINDOWS_DEEP_SPEC_COMMAND);
      onNotify('Windows ayrıntılı donanım komutu kopyalandı.');
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  const installDateFormatted = formatTurkishDateTime(nativeSpecs?.installDateIso);
  const installAgeText = formatDaysSince(nativeSpecs?.installDateIso);
  const lastBootFormatted = formatTurkishDateTime(nativeSpecs?.lastBootIso);

  const primaryCards = snapshot
    ? [
        {
          label: 'İşletim Sistemi',
          value: nativeSpecs ? nativeSpecs.osVersion : snapshot.osGuess,
          detail: nativeSpecs
            ? [
                nativeSpecs.windowsDisplayVersion || nativeSpecs.osRelease,
                nativeSpecs.windowsBuild ? `Build ${nativeSpecs.windowsBuild}` : null,
                nativeSpecs.arch,
              ]
                .filter(Boolean)
                .join(' · ')
            : `${snapshot.platform} · ${snapshot.architecture}`,
        },
        {
          label: nativeSpecs ? 'İşlemci' : 'İşlemci (Çekirdek)',
          value: nativeSpecs
            ? `${nativeSpecs.cpuThreads} İş Parçacığı`
            : snapshot.cpuThreads > 0
              ? `${snapshot.cpuThreads} İş Parçacığı`
              : 'Algılanamadı',
          detail: nativeSpecs ? nativeSpecs.cpuModel : 'Tarayıcıya bildirilen mantıksal çekirdek',
        },
        {
          label: nativeSpecs ? 'Bellek (RAM)' : 'Bellek (Tarayıcı Üst Sınırı)',
          value: nativeSpecs
            ? `${nativeSpecs.totalRamGb} GB`
            : snapshot.memoryGb
              ? `~${snapshot.memoryGb} GB`
              : 'Gizli',
          detail: nativeSpecs
            ? nativeSpecs.ramSummary
              ? `${nativeSpecs.ramSummary} · ${nativeSpecs.freeRamGb} GB boş`
              : `${nativeSpecs.freeRamGb} GB boş kullanılabilir`
            : snapshot.memoryGb
              ? 'Gizlilik nedeniyle en fazla 8 GB raporlanır'
              : 'Bu tarayıcı RAM değerini paylaşmıyor',
        },
        {
          label: 'Ekran Yenileme Hızı',
          value: measuringHz ? 'Ölçülüyor...' : refreshHz ? `${refreshHz} Hz` : 'Ölçülmedi',
          detail: `${snapshot.screenWidth} × ${snapshot.screenHeight} · ${snapshot.devicePixelRatio.toFixed(2)}x ölçek`,
        },
      ]
    : [];

  const identityCards = nativeSpecs
    ? [
        {
          label: 'Son Format (Kurulum) Tarihi',
          value: installDateFormatted || 'Algılanamadı',
          detail: installAgeText || 'Windows kurulum kaydı okunamadı',
        },
        {
          label: 'Windows Sürüm ve Lisans',
          value: nativeSpecs.windowsDisplayVersion
            ? `${nativeSpecs.windowsDisplayVersion}${nativeSpecs.windowsBuild ? ` (${nativeSpecs.windowsBuild})` : ''}`
            : nativeSpecs.osRelease,
          detail: nativeSpecs.licenseStatus
            ? `Lisans: ${nativeSpecs.licenseStatus}`
            : 'Lisans bilgisi standart',
        },
        {
          label: 'Önyükleme ve Güvenlik',
          value: nativeSpecs.biosMode
            ? `${nativeSpecs.biosMode}${nativeSpecs.secureBoot ? ` · SB ${nativeSpecs.secureBoot}` : ''}`
            : 'Standart',
          detail: nativeSpecs.tpmStatus ? `TPM 2.0: ${nativeSpecs.tpmStatus}` : 'TPM bilgisi yok',
        },
        {
          label: 'Son Açılış ve Güç Planı',
          value: lastBootFormatted || `${nativeSpecs.uptimeHours} saat açık`,
          detail: nativeSpecs.powerPlan
            ? `${nativeSpecs.uptimeHours} saat açık · ${nativeSpecs.powerPlan}`
            : `${nativeSpecs.uptimeHours} saat kesintisiz çalışma`,
        },
      ]
    : [];

  const detailRows = snapshot
    ? [
        ...(nativeSpecs
          ? [
              { label: 'Bilgisayar Adı', value: nativeSpecs.hostname, mono: true },
              ...(nativeSpecs.systemModel
                ? [{ label: 'Sistem Üretici ve Model', value: nativeSpecs.systemModel, mono: false }]
                : []),
              ...(installDateFormatted
                ? [
                    {
                      label: 'Son Format (Windows Kurulum) Tarihi',
                      value: installAgeText ? `${installDateFormatted} · ${installAgeText}` : installDateFormatted,
                      mono: true,
                    },
                  ]
                : []),
              ...(lastBootFormatted
                ? [{ label: 'Son Sistem Açılış Zamanı', value: `${lastBootFormatted} (${nativeSpecs.uptimeHours} saat önce)`, mono: true }]
                : [{ label: 'Çalışma Süresi', value: `${nativeSpecs.uptimeHours} saat`, mono: false }]),
              ...(nativeSpecs.windowsDisplayVersion || nativeSpecs.windowsBuild
                ? [
                    {
                      label: 'Windows Sürüm ve Derleme',
                      value: [nativeSpecs.osVersion, nativeSpecs.windowsDisplayVersion, nativeSpecs.windowsBuild ? `Build ${nativeSpecs.windowsBuild}` : null]
                        .filter(Boolean)
                        .join(' · '),
                      mono: true,
                    },
                  ]
                : []),
              ...(nativeSpecs.licenseStatus
                ? [{ label: 'Windows Lisans Durumu', value: nativeSpecs.licenseStatus, mono: false }]
                : []),
              ...(nativeSpecs.powerPlan
                ? [{ label: 'Aktif Güç Planı', value: nativeSpecs.powerPlan, mono: false }]
                : []),
              ...(nativeSpecs.ramSummary
                ? [{ label: 'RAM Modülleri ve Hızı', value: nativeSpecs.ramSummary, mono: true }]
                : []),
              ...(nativeSpecs.gpuName
                ? [{ label: 'Ekran Kartı (Windows)', value: nativeSpecs.gpuName, mono: true }]
                : []),
              ...(nativeSpecs.gpuDriverVersion
                ? [{ label: 'Ekran Kartı Sürücü Sürümü', value: nativeSpecs.gpuDriverVersion, mono: true }]
                : []),
              ...(nativeSpecs.motherboard
                ? [{ label: 'Anakart', value: nativeSpecs.motherboard, mono: true }]
                : []),
              ...(nativeSpecs.biosVersion
                ? [
                    {
                      label: 'BIOS Sürümü ve Tarihi',
                      value: nativeSpecs.biosDate ? `${nativeSpecs.biosVersion} (${nativeSpecs.biosDate})` : nativeSpecs.biosVersion,
                      mono: true,
                    },
                  ]
                : []),
              ...(nativeSpecs.biosMode
                ? [
                    {
                      label: 'Önyükleme Modu & Secure Boot',
                      value: `${nativeSpecs.biosMode}${nativeSpecs.secureBoot ? ` · Secure Boot: ${nativeSpecs.secureBoot}` : ''}`,
                      mono: false,
                    },
                  ]
                : []),
              ...(nativeSpecs.tpmStatus
                ? [{ label: 'TPM 2.0 Güvenlik Modülü', value: nativeSpecs.tpmStatus, mono: false }]
                : []),
            ]
          : [
              {
                label: 'Son Format Tarihi / BIOS / Secure Boot',
                value: 'Masaüstü (.exe) sürümünde veya aşağıdaki PowerShell komutuyla okunur',
                mono: false,
              },
            ]),
        { label: 'Ekran Kartı (WebGL)', value: snapshot.gpuRenderer, mono: true },
        { label: 'GPU Üretici', value: snapshot.gpuVendor, mono: false },
        { label: 'Çalışma Ortamı', value: nativeSpecs ? 'Kurulum Pro Masaüstü (.exe)' : snapshot.browserName, mono: false },
        { label: 'Renk Uzayı ve HDR', value: `${snapshot.colorGamut} · ${snapshot.hdrSupported ? 'HDR Destekli' : 'SDR'} · ${snapshot.colorDepth}-bit`, mono: false },
        { label: 'Kullanılabilir Ekran Alanı', value: `${snapshot.availWidth} × ${snapshot.availHeight} px`, mono: true },
        { label: 'Saat Dilimi ve Dil', value: `${snapshot.timezone} · ${snapshot.language}`, mono: false },
        {
          label: 'Ağ Bağlantısı',
          value: snapshot.online
            ? [
                'Çevrimiçi',
                snapshot.networkType,
                snapshot.downlinkMbps ? `~${snapshot.downlinkMbps} Mbps` : null,
                snapshot.rttMs ? `${snapshot.rttMs} ms` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Çevrimdışı',
          mono: false,
        },
        {
          label: 'Tarayıcı Depolama Kotası',
          value:
            snapshot.storageQuotaGb !== null
              ? `${snapshot.storageQuotaGb.toFixed(1)} GB (${(snapshot.storageUsageMb ?? 0).toFixed(1)} MB kullanılıyor)`
              : 'Algılanamadı',
          mono: true,
        },
        ...(snapshot.batteryLevel !== null
          ? [
              {
                label: 'Pil Durumu',
                value: `%${snapshot.batteryLevel} · ${snapshot.batteryCharging ? 'Şarj oluyor' : 'Pil gücünde'}`,
                mono: false,
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="space-y-8 animate-view-enter">
      {/* Apple Dark Header Banner */}
      <section className="relative rounded-[26px] overflow-hidden kp-panel p-6 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        {archImgOk && (
          <img
            src={archVisualImg}
            alt="İşlemci ve bellek soğutma blokları"
            onError={() => setArchImgOk(false)}
            className="absolute inset-0 w-full h-full object-cover object-right opacity-35 pointer-events-none select-none"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-black via-black/90 to-black/60 pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            Sistem Özellikleri
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">
            {nativeSpecs
              ? 'Bilgisayarınızdan doğrudan okunan gerçek Windows donanım, anakart, BIOS, RAM ve disk sağlık bilgileri listelenir.'
              : 'Tarayıcınızdan güvenli şekilde okunabilen gerçek donanım ve ekran verileri aşağıda listelenir. Hiçbir veri dışarı gönderilmez.'}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={runRefreshTest}
            disabled={measuringHz}
            className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${measuringHz ? 'animate-spin' : ''}`} />
            Hz Ölç
          </button>
          <button
            type="button"
            onClick={handleCopyReport}
            disabled={!snapshot}
            className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Kopyala
          </button>
          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!snapshot}
            className="h-9 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50 shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
          >
            <Download className="w-3.5 h-3.5" />
            Rapor İndir
          </button>
        </div>
      </section>

      {/* Loading Skeleton */}
      {loading && !snapshot ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pb-6 hairline-b">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-[#141416] hairline opacity-70" />
          ))}
        </div>
      ) : (
        <>
          {/* Unboxed Hardware Metric Ribbon */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-y-6 xl:gap-y-0 xl:divide-x xl:divide-white/[0.08] pb-7 hairline-b">
            {primaryCards.map((card, idx) => (
              <div
                key={card.label}
                className={`xl:px-6 first:xl:pl-0 last:xl:pr-0 space-y-1 animate-stagger-in stagger-${Math.min(idx, 10)}`}
              >
                <p className="text-xs text-[#98989d]">{card.label}</p>
                <p className="text-xl font-semibold text-[#f5f5f7] tabular-nums">{card.value}</p>
                <p className="text-xs text-[#636366] truncate" title={card.detail}>
                  {card.detail}
                </p>
              </div>
            ))}
          </section>

          {/* Unboxed Windows Format, License & Security Identity Ribbon (Desktop) */}
          {identityCards.length > 0 && (
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-y-6 xl:gap-y-0 xl:divide-x xl:divide-white/[0.08] pb-7 hairline-b">
              {identityCards.map((card, idx) => (
                <div
                  key={card.label}
                  className={`xl:px-6 first:xl:pl-0 last:xl:pr-0 space-y-1 animate-stagger-in stagger-${Math.min(idx + 4, 10)}`}
                >
                  <p className="text-xs text-[#98989d]">{card.label}</p>
                  <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums truncate" title={card.value}>
                    {card.value}
                  </p>
                  <p className="text-xs text-[#636366] truncate" title={card.detail}>
                    {card.detail}
                  </p>
                </div>
              ))}
            </section>
          )}

          {/* Live System Health Monitor (Desktop) */}
          {nativeBridge && (
            <section className="rounded-[22px] kp-panel overflow-hidden">
              <div className="px-6 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#0a84ff]" />
                  <h2 className="text-base font-semibold text-[#f5f5f7]">Canlı Sistem Sağlığı</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchLiveMetrics}
                    className="h-8 px-3.5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Ölç
                  </button>
                  <button
                    type="button"
                    onClick={() => setLivePolling((v) => !v)}
                    aria-pressed={livePolling}
                    className={`h-8 px-3.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                      livePolling
                        ? 'bg-[#30d158]/15 text-[#30d158]'
                        : 'bg-[#1c1c1e] text-[#98989d] hover:text-[#f5f5f7]'
                    }`}
                  >
                    {livePolling ? 'Canlı Yenile: Açık' : 'Canlı Yenile: Kapalı'}
                  </button>
                </div>
              </div>

              {liveMetrics ? (
                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* CPU */}
                    <div className="p-4 rounded-2xl kp-subrow space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#98989d]">
                          <Cpu className="w-3.5 h-3.5 text-[#636366]" />
                          CPU Kullanımı
                        </span>
                        <span className={`font-semibold tabular-nums ${usageTextColor(liveMetrics.cpuPercent)}`}>
                          %{Math.round(liveMetrics.cpuPercent)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${usageBarColor(liveMetrics.cpuPercent)}`}
                          style={{ width: `${Math.min(100, Math.max(2, Math.round(liveMetrics.cpuPercent)))}%` }}
                        />
                      </div>
                    </div>

                    {/* RAM */}
                    <div className="p-4 rounded-2xl kp-subrow space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#98989d]">
                          <MemoryStick className="w-3.5 h-3.5 text-[#636366]" />
                          Bellek (RAM)
                        </span>
                        <span className={`font-semibold tabular-nums ${usageTextColor(liveMetrics.ramPercent)}`}>
                          {liveMetrics.usedRamGb.toFixed(1)} / {liveMetrics.totalRamGb.toFixed(1)} GB (%{Math.round(liveMetrics.ramPercent)})
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${usageBarColor(liveMetrics.ramPercent)}`}
                          style={{ width: `${Math.min(100, Math.max(2, Math.round(liveMetrics.ramPercent)))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Logical Drives */}
                  {liveMetrics.drives.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-medium text-[#636366]">Mantıksal Sürücüler</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {liveMetrics.drives.map((drive) => (
                          <div
                            key={drive.letter}
                            className="p-3.5 rounded-2xl kp-subrow space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 text-[#f5f5f7] font-medium truncate">
                                <HardDrive className="w-3.5 h-3.5 text-[#636366] shrink-0" />
                                <span className="font-mono">{drive.letter}</span>
                                {drive.label && (
                                  <span className="text-[#636366] font-normal truncate">{drive.label}</span>
                                )}
                              </span>
                              <span className={`tabular-nums shrink-0 ${usageTextColor(drive.usedPercent)}`}>
                                {drive.freeGb.toFixed(1)} GB boş / {drive.totalGb.toFixed(0)} GB
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${usageBarColor(drive.usedPercent)}`}
                                style={{ width: `${Math.min(100, Math.max(2, Math.round(drive.usedPercent)))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 text-xs text-[#636366]">Canlı sistem değerleri okunuyor...</div>
              )}
            </section>
          )}

          {/* Quick Windows Tools (Desktop) */}
          {nativeBridge && (
            <section className="rounded-[22px] kp-panel p-5 space-y-3.5">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Hızlı Windows Araçları</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {QUICK_WINDOWS_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    disabled={launchingToolId !== null}
                    onClick={() => handleLaunchWindowsTool(tool.id, tool.label, tool.target)}
                    className="h-10 px-3.5 rounded-full bg-[#1c1c1e] hover:bg-[#0a84ff] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                  >
                    <span className="truncate">{tool.label}</span>
                    <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Detail Table */}
          <section className="rounded-[22px] kp-panel overflow-hidden">
            <div className="px-6 py-4 hairline-b flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Ayrıntılı Donanım ve Ortam Bilgileri</h2>
              <button
                type="button"
                onClick={scan}
                className="h-8 px-3.5 rounded-full bg-[#0a84ff]/15 hover:bg-[#0a84ff] text-xs font-semibold text-[#409cff] hover:text-white whitespace-nowrap apple-press"
              >
                Yeniden Tara
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {detailRows.map((row) => (
                <div
                  key={row.label}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-6 hover:bg-white/[0.03] transition-colors"
                >
                  <span className="text-sm text-[#98989d] shrink-0">{row.label}</span>
                  <span
                    className={`text-sm text-[#f5f5f7] sm:text-right break-words tabular-nums ${
                      row.mono ? 'font-mono text-[13px]' : ''
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Physical Disks (Native Desktop Mode) */}
      {nativeSpecs && nativeSpecs.disks.length > 0 && (
        <section className="rounded-[22px] kp-panel overflow-hidden">
          <div className="px-6 py-4 hairline-b">
            <h2 className="text-base font-semibold text-[#f5f5f7]">Fiziksel Diskler ve Sağlık Durumu</h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {nativeSpecs.disks.map((disk, idx) => (
              <div
                key={`${disk.FriendlyName || 'disk'}-${idx}`}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#f5f5f7] truncate">
                    {disk.FriendlyName || `Disk ${idx + 1}`}
                  </p>
                  <p className="text-xs text-[#636366]">
                    {disk.MediaType || 'Belirtilmemiş'} · {disk.SizeGB ?? '?'} GB
                  </p>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    disk.HealthStatus === 'Healthy' ? 'text-[#30d158]' : 'text-[#ff9f0a]'
                  }`}
                >
                  {disk.HealthStatus === 'Healthy' ? 'Sağlıklı' : disk.HealthStatus || 'Bilinmiyor'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Windows Deep Hardware Command (Web Fallback) */}
      {!nativeSpecs && (
        <section className="p-6 rounded-[22px] kp-panel space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">
                Tam Windows Donanım Raporu (Anakart, BIOS, RAM, SSD)
              </h2>
              <p className="text-sm text-[#98989d]">
                Güvenlik gereği tarayıcılar anakart modelini, gerçek RAM frekansını ve disk sağlığını okuyamaz.
                Kurulum Pro masaüstü (.exe) sürümünde bu veriler otomatik okunur; webde aşağıdaki PowerShell komutunu kullanabilirsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPsCommand}
              className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
            >
              <Copy className="w-3.5 h-3.5" />
              Komutu Kopyala
            </button>
          </div>
          <pre className="p-4 rounded-2xl bg-black hairline text-xs font-mono text-[#f5f5f7] overflow-x-auto leading-relaxed">
            {WINDOWS_DEEP_SPEC_COMMAND}
          </pre>
        </section>
      )}
    </div>
  );
}
