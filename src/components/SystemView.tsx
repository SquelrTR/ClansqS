import { useEffect, useState } from 'react';
import { Copy, Download, RefreshCw } from 'lucide-react';
import type { SystemSnapshot } from '../types';
import { getNativeBridge, type NativeSystemSpecs } from '../utils/native';
import {
  collectSystemSnapshot,
  formatSystemReportText,
  measureRefreshRate,
  WINDOWS_DEEP_SPEC_COMMAND,
} from '../utils/system';
import { triggerFileDownload } from '../utils/scripts';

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
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f5f5f7]">
            Sistem Özellikleri
          </h1>
          <p className="text-sm text-[#a1a1a6] max-w-2xl">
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
            className="h-9 px-3.5 rounded-xl bg-[#1c1c1e] hover:bg-[#252529] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${measuringHz ? 'animate-spin' : ''}`} />
            Hz Ölç
          </button>
          <button
            type="button"
            onClick={handleCopyReport}
            disabled={!snapshot}
            className="h-9 px-3.5 rounded-xl bg-[#1c1c1e] hover:bg-[#252529] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Kopyala
          </button>
          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!snapshot}
            className="h-9 px-3.5 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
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
            <div key={i} className="h-28 rounded-2xl bg-[#141416] hairline animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {primaryCards.map((card) => (
              <div
                key={card.label}
                className="p-5 rounded-2xl bg-[#141416] hairline space-y-1.5"
              >
                <p className="text-xs text-[#a1a1a6]">{card.label}</p>
                <p className="text-xl font-semibold text-[#f5f5f7] tabular-nums">{card.value}</p>
                <p className="text-xs text-[#76767d]">{card.detail}</p>
              </div>
            ))}
          </div>

          {/* Detail Table */}
          <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
            <div className="px-6 py-4 hairline-b flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Ayrıntılı Donanım ve Ortam Bilgileri</h2>
              <button
                type="button"
                onClick={scan}
                className="text-xs font-medium text-[#0a84ff] hover:text-[#3399ff] whitespace-nowrap"
              >
                Yeniden Tara
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {detailRows.map((row) => (
                <div
                  key={row.label}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-6 hover:bg-[#1a1a1e] transition-colors"
                >
                  <span className="text-sm text-[#a1a1a6] shrink-0">{row.label}</span>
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
        <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
          <div className="px-6 py-4 hairline-b">
            <h2 className="text-base font-semibold text-[#f5f5f7]">Fiziksel Diskler ve Sağlık Durumu</h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {nativeSpecs.disks.map((disk, idx) => (
              <div
                key={`${disk.FriendlyName || 'disk'}-${idx}`}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1a1a1e] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#f5f5f7] truncate">
                    {disk.FriendlyName || `Disk ${idx + 1}`}
                  </p>
                  <p className="text-xs text-[#76767d]">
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
        <section className="p-6 rounded-2xl bg-[#0e0e10] hairline space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">
                Tam Windows Donanım Raporu (Anakart, BIOS, RAM, SSD)
              </h2>
              <p className="text-sm text-[#a1a1a6]">
                Güvenlik gereği tarayıcılar anakart modelini, gerçek RAM frekansını ve disk sağlığını okuyamaz.
                Kurulum Pro masaüstü (.exe) sürümünde bu veriler otomatik okunur; webde aşağıdaki PowerShell komutunu kullanabilirsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPsCommand}
              className="h-9 px-4 rounded-xl bg-[#252529] hover:bg-[#323237] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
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
