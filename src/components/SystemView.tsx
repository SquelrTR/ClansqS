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

const QUICK_WINDOWS_TOOLS = [
  { id: 'devmgmt', label: 'Aygıt Yöneticisi', target: 'devmgmt.msc' },
  { id: 'diskmgmt', label: 'Disk Yönetimi', target: 'diskmgmt.msc' },
  { id: 'taskmgr', label: 'Görev Yöneticisi', target: 'taskmgr.exe' },
  { id: 'services', label: 'Hizmetler', target: 'services.msc' },
  { id: 'powercfg', label: 'Güç Planı', target: 'powercfg.cpl' },
  { id: 'storage', label: 'Depolama Ayarları', target: 'ms-settings:storagesense' },
] as const;

function usageBarColor(pct: number): string {
  if (pct >= 90) return 'bg-[#ef4444]';
  if (pct >= 75) return 'bg-[#f59e0b]';
  return 'bg-[#3b82f6]';
}

function usageTextColor(pct: number): string {
  if (pct >= 90) return 'text-[#ef4444]';
  if (pct >= 75) return 'text-[#f59e0b]';
  return 'text-[#f4f6fa]';
}

interface SystemViewProps {
  onNotify: (msg: string) => void;
}

function formatNativeExtraReport(native: NativeSystemSpecs): string {
  const diskLines = native.disks.length
    ? native.disks.map(
        (d) =>
          `  - ${d.FriendlyName || 'Disk'} | ${d.SizeGB ?? '?'} GB | ${d.MediaType || '-'} | Sağlık: ${d.HealthStatus || '-'}`
      )
    : ['  - Algılanamadı'];
  return [
    '',
    '--- Windows Masaüstü Donanım Raporu ---',
    `Bilgisayar Adı: ${native.hostname}`,
    `İşletim Sistemi: ${native.osVersion} (${native.osRelease} · ${native.arch})`,
    `İşlemci: ${native.cpuModel} (${native.cpuThreads} iş parçacığı)`,
    `Bellek (RAM): ${native.totalRamGb} GB Toplam · ${native.freeRamGb} GB Boş`,
    `Ekran Kartı (Windows): ${native.gpuName || 'Algılanamadı'}`,
    `Anakart: ${native.motherboard || 'Algılanamadı'}`,
    `BIOS Sürümü: ${native.biosVersion || 'Algılanamadı'}`,
    `Çalışma Süresi: ${native.uptimeHours} saat`,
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

  const primaryCards = snapshot
    ? [
        {
          label: 'İşletim Sistemi',
          value: nativeSpecs ? nativeSpecs.osVersion : snapshot.osGuess,
          detail: nativeSpecs
            ? `${nativeSpecs.osRelease} · ${nativeSpecs.arch}`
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
            ? `${nativeSpecs.freeRamGb} GB boş kullanılabilir`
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

  const detailRows = snapshot
    ? [
        ...(nativeSpecs
          ? [
              { label: 'Bilgisayar Adı', value: nativeSpecs.hostname, mono: true },
              ...(nativeSpecs.gpuName
                ? [{ label: 'Ekran Kartı (Windows)', value: nativeSpecs.gpuName, mono: true }]
                : []),
              ...(nativeSpecs.motherboard
                ? [{ label: 'Anakart', value: nativeSpecs.motherboard, mono: true }]
                : []),
              ...(nativeSpecs.biosVersion
                ? [{ label: 'BIOS Sürümü', value: nativeSpecs.biosVersion, mono: true }]
                : []),
              { label: 'Çalışma Süresi', value: `${nativeSpecs.uptimeHours} saat`, mono: false },
            ]
          : []),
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f4f6fa]">
            Sistem Özellikleri
          </h1>
          <p className="text-sm text-[#9ba4b5] max-w-2xl">
            {nativeSpecs
              ? 'Bilgisayarınızdan doğrudan okunan gerçek Windows donanım, anakart, BIOS, RAM ve disk sağlık bilgileri listelenir.'
              : 'Tarayıcınızdan güvenli şekilde okunabilen gerçek donanım ve ekran verileri aşağıda listelenir. Hiçbir veri dışarı gönderilmez.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={runRefreshTest}
            disabled={measuringHz}
            className="h-9 px-3.5 rounded-xl bg-[#1a1f28] hover:bg-[#222834] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${measuringHz ? 'animate-spin' : ''}`} />
            Hz Ölç
          </button>
          <button
            type="button"
            onClick={handleCopyReport}
            disabled={!snapshot}
            className="h-9 px-3.5 rounded-xl bg-[#1a1f28] hover:bg-[#222834] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Kopyala
          </button>
          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!snapshot}
            className="h-9 px-3.5 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Rapor İndir
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !snapshot ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#13161d] hairline animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {primaryCards.map((card) => (
              <div
                key={card.label}
                className="p-5 rounded-2xl bg-[#13161d] hairline space-y-1.5"
              >
                <p className="text-xs text-[#9ba4b5]">{card.label}</p>
                <p className="text-xl font-semibold text-[#f4f6fa] tabular-nums">{card.value}</p>
                <p className="text-xs text-[#6c7587]">{card.detail}</p>
              </div>
            ))}
          </div>

          {/* Live System Health Monitor (Desktop) */}
          {nativeBridge && (
            <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
              <div className="px-6 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#3b82f6]" />
                  <h2 className="text-base font-semibold text-[#f4f6fa]">Canlı Sistem Sağlığı</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchLiveMetrics}
                    className="h-8 px-3 rounded-lg bg-[#1a1f28] hover:bg-[#222834] text-xs font-medium text-[#d1d1d6] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Ölç
                  </button>
                  <button
                    type="button"
                    onClick={() => setLivePolling((v) => !v)}
                    aria-pressed={livePolling}
                    className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
                      livePolling
                        ? 'bg-[#22c55e]/15 text-[#4ade80]'
                        : 'bg-[#1a1f28] text-[#9ba4b5] hover:text-[#f4f6fa]'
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
                    <div className="p-4 rounded-xl bg-[#0d0f14] hairline space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#9ba4b5]">
                          <Cpu className="w-3.5 h-3.5 text-[#6c7587]" />
                          CPU Kullanımı
                        </span>
                        <span className={`font-semibold tabular-nums ${usageTextColor(liveMetrics.cpuPercent)}`}>
                          %{Math.round(liveMetrics.cpuPercent)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${usageBarColor(liveMetrics.cpuPercent)}`}
                          style={{ width: `${Math.min(100, Math.max(2, Math.round(liveMetrics.cpuPercent)))}%` }}
                        />
                      </div>
                    </div>

                    {/* RAM */}
                    <div className="p-4 rounded-xl bg-[#0d0f14] hairline space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#9ba4b5]">
                          <MemoryStick className="w-3.5 h-3.5 text-[#6c7587]" />
                          Bellek (RAM)
                        </span>
                        <span className={`font-semibold tabular-nums ${usageTextColor(liveMetrics.ramPercent)}`}>
                          {liveMetrics.usedRamGb.toFixed(1)} / {liveMetrics.totalRamGb.toFixed(1)} GB (%{Math.round(liveMetrics.ramPercent)})
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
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
                      <p className="text-xs font-medium text-[#6c7587]">Mantıksal Sürücüler</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {liveMetrics.drives.map((drive) => (
                          <div
                            key={drive.letter}
                            className="p-3.5 rounded-xl bg-[#0d0f14] hairline space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 text-[#f4f6fa] font-medium truncate">
                                <HardDrive className="w-3.5 h-3.5 text-[#6c7587] shrink-0" />
                                <span className="font-mono">{drive.letter}</span>
                                {drive.label && (
                                  <span className="text-[#6c7587] font-normal truncate">{drive.label}</span>
                                )}
                              </span>
                              <span className={`tabular-nums shrink-0 ${usageTextColor(drive.usedPercent)}`}>
                                {drive.freeGb.toFixed(1)} GB boş / {drive.totalGb.toFixed(0)} GB
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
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
                <div className="p-6 text-xs text-[#6c7587]">Canlı sistem değerleri okunuyor...</div>
              )}
            </section>
          )}

          {/* Quick Windows Tools (Desktop) */}
          {nativeBridge && (
            <section className="rounded-2xl bg-[#13161d] hairline p-5 space-y-3.5">
              <h2 className="text-base font-semibold text-[#f4f6fa]">Hızlı Windows Araçları</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {QUICK_WINDOWS_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    disabled={launchingToolId !== null}
                    onClick={() => handleLaunchWindowsTool(tool.id, tool.label, tool.target)}
                    className="h-10 px-3 rounded-xl bg-[#1a1f28] hover:bg-[#222834] hairline text-xs font-medium text-[#f4f6fa] inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                  >
                    <span className="truncate">{tool.label}</span>
                    <ExternalLink className="w-3 h-3 text-[#6c7587] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Detail Table */}
          <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
            <div className="px-6 py-4 hairline-b flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#f4f6fa]">Ayrıntılı Donanım ve Ortam Bilgileri</h2>
              <button
                type="button"
                onClick={scan}
                className="text-xs font-medium text-[#3b82f6] hover:text-[#60a5fa] whitespace-nowrap"
              >
                Yeniden Tara
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {detailRows.map((row) => (
                <div
                  key={row.label}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-6 hover:bg-[#1a1f28] transition-colors"
                >
                  <span className="text-sm text-[#9ba4b5] shrink-0">{row.label}</span>
                  <span
                    className={`text-sm text-[#f4f6fa] sm:text-right break-words tabular-nums ${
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
        <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
          <div className="px-6 py-4 hairline-b">
            <h2 className="text-base font-semibold text-[#f4f6fa]">Fiziksel Diskler ve Sağlık Durumu</h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {nativeSpecs.disks.map((disk, idx) => (
              <div
                key={`${disk.FriendlyName || 'disk'}-${idx}`}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1a1f28] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#f4f6fa] truncate">
                    {disk.FriendlyName || `Disk ${idx + 1}`}
                  </p>
                  <p className="text-xs text-[#6c7587]">
                    {disk.MediaType || 'Belirtilmemiş'} · {disk.SizeGB ?? '?'} GB
                  </p>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    disk.HealthStatus === 'Healthy' ? 'text-[#22c55e]' : 'text-[#f59e0b]'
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
        <section className="p-6 rounded-2xl bg-[#0f1218] hairline space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f4f6fa]">
                Tam Windows Donanım Raporu (Anakart, BIOS, RAM, SSD)
              </h2>
              <p className="text-sm text-[#9ba4b5]">
                Güvenlik gereği tarayıcılar anakart modelini, gerçek RAM frekansını ve disk sağlığını okuyamaz.
                Kurulum Pro masaüstü (.exe) sürümünde bu veriler otomatik okunur; webde aşağıdaki PowerShell komutunu kullanabilirsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPsCommand}
              className="h-9 px-4 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
            >
              <Copy className="w-3.5 h-3.5" />
              Komutu Kopyala
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-black hairline text-xs font-mono text-[#d1d1d6] overflow-x-auto leading-relaxed">
            {WINDOWS_DEEP_SPEC_COMMAND}
          </pre>
        </section>
      )}
    </div>
  );
}
