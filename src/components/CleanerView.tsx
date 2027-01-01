import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderSearch,
  Loader2,
  Play,
  RefreshCw,
  ScanSearch,
  Trash2,
} from 'lucide-react';
import { DNS_PRESETS, OPTIMIZATION_TWEAKS, STARTUP_NETWORK_TOOLS } from '../data/catalog';
import type { AnalyzedFileEntry, FolderScanResult, TweakGroup } from '../types';
import {
  getNativeBridge,
  type NativeCleanupTarget,
  type NativeStartupItem,
} from '../utils/native';
import { formatBytes } from '../utils/system';

interface CleanerViewProps {
  selectedTweakIds: string[];
  selectedDnsId: string | null;
  onToggleTweak: (id: string) => void;
  onSelectDns: (id: string | null) => void;
  onNotify: (msg: string) => void;
}

const GROUPS: ('Tümü' | TweakGroup)[] = ['Tümü', 'Temizlik', 'Performans', 'Gizlilik', 'Sistem'];

export function CleanerView({
  selectedTweakIds,
  selectedDnsId,
  onToggleTweak,
  onSelectDns,
  onNotify,
}: CleanerViewProps) {
  const nativeBridge = getNativeBridge();
  const [subTab, setSubTab] = useState<'disk' | 'tweaks' | 'analyzer' | 'network'>(
    () => (nativeBridge ? 'disk' : 'tweaks')
  );
  const [activeGroup, setActiveGroup] = useState<'Tümü' | TweakGroup>('Tümü');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<FolderScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [cleanupTargets, setCleanupTargets] = useState<NativeCleanupTarget[]>([]);
  const [selectedCleanIds, setSelectedCleanIds] = useState<string[]>([]);
  const [cleanScanning, setCleanScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [lastFreedBytes, setLastFreedBytes] = useState<number | null>(null);
  const [startupItems, setStartupItems] = useState<NativeStartupItem[]>([]);
  const [startupLoaded, setStartupLoaded] = useState(false);
  const [startupLoading, setStartupLoading] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [togglingStartupKey, setTogglingStartupKey] = useState<string | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const visibleTweaks = useMemo(() => {
    if (activeGroup === 'Tümü') return OPTIMIZATION_TWEAKS;
    return OPTIMIZATION_TWEAKS.filter((t) => t.group === activeGroup);
  }, [activeGroup]);

  const loadStartupItems = useCallback(async () => {
    if (!nativeBridge) return;
    setStartupLoading(true);
    setStartupError(null);
    try {
      const res = await nativeBridge.getStartupItems();
      if (res.ok) {
        setStartupItems(res.items);
      } else {
        setStartupError(res.error || 'Başlangıç programları okunamadı.');
      }
      setStartupLoaded(true);
    } catch {
      setStartupError('Başlangıç programları okunurken hata oluştu.');
      setStartupLoaded(true);
    } finally {
      setStartupLoading(false);
    }
  }, [nativeBridge]);

  useEffect(() => {
    if (subTab === 'network' && nativeBridge && !startupLoaded && !startupLoading) {
      loadStartupItems();
    }
  }, [subTab, nativeBridge, startupLoaded, startupLoading, loadStartupItems]);

  const handleScanCleanup = useCallback(async () => {
    if (!nativeBridge || cleanScanning) return;
    setCleanScanning(true);
    setLastFreedBytes(null);
    try {
      const res = await nativeBridge.scanCleanupTargets();
      if (res.ok) {
        setCleanupTargets(res.targets);
        setSelectedCleanIds(
          res.targets.filter((t) => t.sizeBytes > 0).map((t) => t.id)
        );
        const total = res.targets.reduce((acc, t) => acc + t.sizeBytes, 0);
        onNotify(`Tarama tamamlandı: ${formatBytes(total)} temizlenebilir alan bulundu.`);
      } else {
        onNotify(res.error || 'Temizlik taraması başarısız oldu.');
      }
    } finally {
      setCleanScanning(false);
    }
  }, [nativeBridge, cleanScanning, onNotify]);

  async function handleRunCleanup() {
    if (!nativeBridge || cleaning || selectedCleanIds.length === 0) return;
    setCleaning(true);
    try {
      const res = await nativeBridge.cleanTargets(selectedCleanIds);
      if (res.ok) {
        setLastFreedBytes(res.freedBytes);
        onNotify(`${formatBytes(res.freedBytes)} alan temizlendi.`);
        await handleScanCleanup();
      } else {
        onNotify(res.error || 'Temizlik sırasında hata oluştu.');
      }
    } finally {
      setCleaning(false);
    }
  }

  function toggleCleanId(id: string) {
    setSelectedCleanIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const totalSelectedCleanBytes = cleanupTargets
    .filter((t) => selectedCleanIds.includes(t.id))
    .reduce((acc, t) => acc + t.sizeBytes, 0);

  async function handleToggleStartupItem(item: NativeStartupItem) {
    if (!nativeBridge || togglingStartupKey) return;
    const key = `${item.scope}:${item.name}`;
    setTogglingStartupKey(key);
    try {
      const targetEnable = !item.enabled;
      const res = await nativeBridge.toggleStartupItem(item.name, item.scope, targetEnable);
      if (res.ok) {
        setStartupItems((prev) =>
          prev.map((s) =>
            s.scope === item.scope && s.name === item.name ? { ...s, enabled: targetEnable } : s
          )
        );
        onNotify(
          `${item.name} başlangıçta ${targetEnable ? 'etkinleştirildi' : 'devre dışı bırakıldı'}.`
        );
      } else {
        onNotify(
          res.error || `${item.name} değiştirilemedi (HKLM için yönetici izni gerekebilir).`
        );
      }
    } finally {
      setTogglingStartupKey(null);
    }
  }

  async function handleCopySingleCommand(cmd: string, title: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify(`${title} komutu kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleRunNativeCommand(key: string, cmd: string, title: string) {
    if (!nativeBridge || runningKey) return;
    setRunningKey(key);
    try {
      const res = await nativeBridge.runPowerShell(cmd);
      if (res.ok) {
        onNotify(`${title} uygulandı.`);
      } else {
        const msg = res.stderr || res.stdout || `Hata kodu: ${res.code}`;
        onNotify(`${title} başarısız: ${msg.slice(0, 90)}`);
      }
    } finally {
      setRunningKey(null);
    }
  }

  async function handlePickFolderClick() {
    if (nativeBridge) {
      setScanning(true);
      try {
        const res = await nativeBridge.pickAndScanFolder();
        if (res) {
          setScanResult(res);
          onNotify(`${res.folderName} tarandı (${res.totalFiles.toLocaleString('tr-TR')} dosya).`);
        }
      } catch {
        onNotify('Klasör taraması sırasında hata oluştu.');
      } finally {
        setScanning(false);
      }
      return;
    }
    dirInputRef.current?.click();
  }

  function handleFolderSelected(files: FileList | null) {
    if (!files || files.length === 0) return;
    setScanning(true);

    window.setTimeout(() => {
      try {
        const entries: AnalyzedFileEntry[] = [];
        const extMap = new Map<string, { size: number; count: number }>();
        const sigMap = new Map<string, { name: string; size: number; paths: string[] }>();
        let totalSize = 0;

        const firstPath = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const folderName = firstPath.includes('/') ? firstPath.split('/')[0] : 'Seçili Klasör';

        for (let i = 0; i < files.length; i += 1) {
          const f = files[i];
          const relPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
          const dotIdx = f.name.lastIndexOf('.');
          const ext = dotIdx > 0 ? f.name.slice(dotIdx).toLowerCase() : 'uzantısız';

          totalSize += f.size;
          entries.push({
            name: f.name,
            path: relPath,
            size: f.size,
            extension: ext,
            lastModified: f.lastModified,
          });

          const prevExt = extMap.get(ext) ?? { size: 0, count: 0 };
          extMap.set(ext, { size: prevExt.size + f.size, count: prevExt.count + 1 });

          if (f.size >= 1024) {
            const sig = `${f.name.toLowerCase()}::${f.size}`;
            const prevSig = sigMap.get(sig);
            if (prevSig) {
              prevSig.paths.push(relPath);
            } else {
              sigMap.set(sig, { name: f.name, size: f.size, paths: [relPath] });
            }
          }
        }

        const largestFiles = [...entries].sort((a, b) => b.size - a.size).slice(0, 12);
        const extensionBreakdown = [...extMap.entries()]
          .map(([ext, data]) => ({ ext, size: data.size, count: data.count }))
          .sort((a, b) => b.size - a.size)
          .slice(0, 8);

        const duplicateGroups = [...sigMap.entries()]
          .filter(([, g]) => g.paths.length > 1)
          .map(([signature, g]) => ({
            signature,
            name: g.name,
            count: g.paths.length,
            wastedSize: g.size * (g.paths.length - 1),
            paths: g.paths,
          }))
          .sort((a, b) => b.wastedSize - a.wastedSize)
          .slice(0, 10);

        setScanResult({
          folderName,
          totalFiles: files.length,
          totalSize,
          largestFiles,
          extensionBreakdown,
          duplicateGroups,
          scannedAt: Date.now(),
        });
        onNotify(`${folderName} tarandı (${files.length} dosya).`);
      } finally {
        setScanning(false);
      }
    }, 60);
  }

  const maxExtSize = scanResult?.extensionBreakdown[0]?.size || 1;
  const totalWastedDuplicates =
    scanResult?.duplicateGroups.reduce((acc, g) => acc + g.wastedSize, 0) ?? 0;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f4f6fa]">
            Temizlik ve Optimizasyon
          </h1>
          <p className="text-sm text-[#9ba4b5] max-w-2xl">
            Güvenli Windows temizlik ve performans ayarlarını betiğinize ekleyin ya da kendi bilgisayarınızdaki bir klasörü yerel olarak analiz edin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl kp-surface self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('disk')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'disk'
                ? 'bg-[#222834] text-[#f4f6fa]'
                : 'text-[#9ba4b5] hover:text-[#f4f6fa]'
            }`}
          >
            Disk Temizleyici
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tweaks')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'tweaks'
                ? 'bg-[#222834] text-[#f4f6fa]'
                : 'text-[#9ba4b5] hover:text-[#f4f6fa]'
            }`}
          >
            Windows Ayarları
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analyzer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'analyzer'
                ? 'bg-[#222834] text-[#f4f6fa]'
                : 'text-[#9ba4b5] hover:text-[#f4f6fa]'
            }`}
          >
            Klasör Analizi
          </button>
          <button
            type="button"
            onClick={() => setSubTab('network')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'network'
                ? 'bg-[#222834] text-[#f4f6fa]'
                : 'text-[#9ba4b5] hover:text-[#f4f6fa]'
            }`}
          >
            Başlangıç & Ağ
          </button>
        </div>
      </div>

      {subTab === 'disk' && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl kp-surface flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-lg font-semibold text-[#f4f6fa]">
                Temp ve Önbellek Temizleyici
              </h2>
              <p className="text-sm text-[#9ba4b5] leading-relaxed">
                {nativeBridge
                  ? 'Temizlemeden önce Windows Temp, Prefetch, DirectX shader, Windows Update artıkları, tarayıcı önbellekleri ve Geri Dönüşüm Kutusu boyutlarını ölçün.'
                  : 'Gerçek disk boyutlarını ölçüp tek tıkla silme özelliği Windows masaüstü (.exe) uygulamasında çalışır. Webde aşağıdaki Windows Ayarları sekmesinden PowerShell temizlik betiği üretebilirsiniz.'}
              </p>
            </div>
            {nativeBridge ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={cleanScanning || cleaning}
                  onClick={handleScanCleanup}
                  className="h-10 px-4 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                >
                  {cleanScanning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ScanSearch className="w-3.5 h-3.5 text-[#3b82f6]" />
                  )}
                  {cleanScanning ? 'Taranıyor...' : 'Önce Boyutları Tara'}
                </button>
                {cleanupTargets.length > 0 && (
                  <button
                    type="button"
                    disabled={cleaning || cleanScanning || selectedCleanIds.length === 0}
                    onClick={handleRunCleanup}
                    className="h-10 px-4 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                  >
                    {cleaning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    {cleaning
                      ? 'Temizleniyor...'
                      : `Seçilenleri Temizle (${formatBytes(totalSelectedCleanBytes)})`}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSubTab('tweaks')}
                className="h-10 px-4 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-xs font-medium whitespace-nowrap shrink-0 self-start md:self-auto apple-press"
              >
                PowerShell Ayarlarına Geç
              </button>
            )}
          </div>

          {lastFreedBytes !== null && (
            <div className="px-5 py-3.5 rounded-xl bg-[#22c55e]/10 border border-[#22c55e]/30 text-sm font-medium text-[#4ade80] tabular-nums">
              Son temizlikte toplam {formatBytes(lastFreedBytes)} disk alanı geri kazanıldı.
            </div>
          )}

          {nativeBridge && cleanupTargets.length > 0 && (
            <section className="kp-surface rounded-2xl overflow-hidden">
              <div className="divide-y divide-white/[0.06]">
                {cleanupTargets.map((target) => {
                  const checked = selectedCleanIds.includes(target.id);
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => toggleCleanId(target.id)}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#1a1f28]/60 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#3b82f6] text-white'
                              : 'bg-[#222834] text-transparent border border-white/10'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-medium text-[#f4f6fa] truncate">
                            {target.name}
                            {target.requiresAdmin ? (
                              <span className="ml-2 text-[11px] font-normal text-[#f59e0b]">
                                Yönetici
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-[#6c7587] truncate">{target.description}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-mono font-medium text-[#f4f6fa] tabular-nums">
                          {formatBytes(target.sizeBytes)}
                        </p>
                        <p className="text-[11px] text-[#6c7587] tabular-nums">
                          {target.fileCount.toLocaleString('tr-TR')} öğe
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === 'tweaks' && (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {GROUPS.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setActiveGroup(grp)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 apple-press ${
                  activeGroup === grp
                    ? 'bg-[#f4f6fa] text-black'
                    : 'text-[#9ba4b5] hover:text-[#f4f6fa] hover:bg-[#1a1f28]'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {visibleTweaks.map((tweak) => {
              const selected = selectedTweakIds.includes(tweak.id);
              const expanded = expandedId === tweak.id;

              return (
                <div
                  key={tweak.id}
                  className={`rounded-2xl transition-colors overflow-hidden ${
                    selected
                      ? 'bg-[#151e30] border border-[#3b82f6]/50'
                      : 'bg-[#13161d] hover:bg-[#1a1f28] hairline'
                  }`}
                >
                  <div className="p-5 flex items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs text-[#6c7587]">
                        {tweak.group} ·{' '}
                        <span
                          className={
                            tweak.risk === 'Güvenli' ? 'text-[#22c55e]' : 'text-[#f59e0b]'
                          }
                        >
                          {tweak.risk}
                        </span>
                        {tweak.requiresAdmin ? ' · Yönetici gerekir' : ''}
                      </p>
                      <h3 className="text-[16px] font-semibold text-[#f4f6fa]">
                        {tweak.title}
                      </h3>
                      <p className="text-sm text-[#9ba4b5] leading-relaxed">
                        {tweak.description}
                      </p>
                      <p className="text-xs text-[#6c7587] pt-0.5">Etki: {tweak.impact}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : tweak.id)}
                        aria-label={expanded ? 'Komutu gizle' : 'Komutu göster'}
                        className="h-9 px-3 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-xs font-medium text-[#d1d1d6] inline-flex items-center gap-1 whitespace-nowrap apple-press"
                      >
                        Kod
                        {expanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {nativeBridge && (
                        <button
                          type="button"
                          disabled={runningKey !== null}
                          onClick={() =>
                            handleRunNativeCommand(tweak.id, tweak.powershellCommand, tweak.title)
                          }
                          className="h-9 px-3 rounded-xl bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#4ade80] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                        >
                          {runningKey === tweak.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          {runningKey === tweak.id ? 'Çalışıyor' : 'Uygula'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleTweak(tweak.id)}
                        aria-pressed={selected}
                        className={`h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press ${
                          selected
                            ? 'bg-[#3b82f6] text-white'
                            : 'bg-[#222834] text-[#f4f6fa] hover:bg-[#2c3444]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                        {selected ? 'Pakette' : 'Ekle'}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="px-5 pb-5 pt-2 space-y-2.5 hairline-t bg-black/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[#6c7587]">Şeffaf PowerShell Komutu</span>
                        <button
                          type="button"
                          onClick={() => handleCopySingleCommand(tweak.powershellCommand, tweak.title)}
                          className="text-xs font-medium text-[#3b82f6] hover:text-[#60a5fa] inline-flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          Tek başına kopyala
                        </button>
                      </div>
                      <pre className="p-3.5 rounded-xl bg-black hairline text-xs font-mono text-[#d1d1d6] overflow-x-auto leading-relaxed">
                        {tweak.powershellCommand}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'analyzer' && (
        /* Real Local Folder Size & Duplicate Analyzer */
        <div className="space-y-6">
          <div className="p-8 rounded-2xl bg-[#13161d] hairline flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-lg font-semibold text-[#f4f6fa]">
                Yerel Klasör Boyutu ve Kopya Dosya Tarayıcısı
              </h2>
              <p className="text-sm text-[#9ba4b5] leading-relaxed">
                {nativeBridge
                  ? 'İndirilenler veya Masaüstü gibi bir klasör seçin. Masaüstü uygulaması klasörü yerel diskten doğrudan tarayarak en büyük dosyaları, uzantı dağılımını ve aynı isim-boyutlu kopyaları listeler.'
                  : 'İndirilenler veya Masaüstü gibi bir klasör seçin. Tarayıcı tüm dosyaları yüklemeden yalnızca kendi cihazınızda analiz ederek en büyük dosyaları, uzantı dağılımını ve aynı isim-boyutlu kopyaları listeler.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={scanning}
                onClick={handlePickFolderClick}
                className="h-11 px-5 rounded-full bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press disabled:opacity-50"
              >
                <FolderSearch className="w-4 h-4" />
                {scanning ? 'Taranıyor...' : 'Klasör Seç'}
              </button>
              {scanResult && (
                <button
                  type="button"
                  onClick={() => setScanResult(null)}
                  aria-label="Analiz sonucunu temizle"
                  className="h-11 w-11 rounded-full bg-[#222834] hover:bg-[#2c3444] text-[#9ba4b5] hover:text-white inline-flex items-center justify-center apple-press"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <input
                ref={dirInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  handleFolderSelected(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {scanResult && (
            <div className="space-y-6 animate-view-enter">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 px-6 rounded-2xl bg-[#13161d] hairline">
                <div>
                  <p className="text-xs text-[#9ba4b5]">Klasör ve Dosya Sayısı</p>
                  <p className="text-xl font-semibold text-[#f4f6fa] mt-1 tabular-nums">
                    {scanResult.totalFiles.toLocaleString('tr-TR')} dosya
                  </p>
                  <p className="text-xs text-[#6c7587] truncate">{scanResult.folderName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#9ba4b5]">Toplam Boyut</p>
                  <p className="text-xl font-semibold text-[#f4f6fa] mt-1 tabular-nums">
                    {formatBytes(scanResult.totalSize)}
                  </p>
                  <p className="text-xs text-[#6c7587]">Yerel disk taraması</p>
                </div>
                <div>
                  <p className="text-xs text-[#9ba4b5]">Olası Kopya Dosya Alanı</p>
                  <p className="text-xl font-semibold text-[#f59e0b] mt-1 tabular-nums">
                    {formatBytes(totalWastedDuplicates)}
                  </p>
                  <p className="text-xs text-[#6c7587] tabular-nums">
                    {scanResult.duplicateGroups.length} kopya grubu
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Largest Files */}
                <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">En Büyük Dosyalar</h3>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {scanResult.largestFiles.map((file) => (
                      <div
                        key={file.path}
                        className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#1a1f28] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm text-[#f4f6fa] truncate">{file.name}</p>
                          <p className="text-xs text-[#6c7587] truncate">{file.path}</p>
                        </div>
                        <span className="text-xs font-mono text-[#d1d1d6] shrink-0 tabular-nums">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Extension Breakdown */}
                <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">Dosya Türü Dağılımı</h3>
                  </div>
                  <div className="p-5 space-y-4">
                    {scanResult.extensionBreakdown.map((item) => {
                      const widthPct = Math.max(3, Math.round((item.size / maxExtSize) * 100));
                      return (
                        <div key={item.ext} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[#f4f6fa]">
                              {item.ext}{' '}
                              <span className="font-sans text-[#6c7587]">({item.count} dosya)</span>
                            </span>
                            <span className="font-mono text-[#9ba4b5] tabular-nums">
                              {formatBytes(item.size)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#3b82f6] animate-bar-grow"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {scanResult.duplicateGroups.length > 0 && (
                <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">
                      Olası Kopya Dosyalar (Aynı Ad ve Boyut)
                    </h3>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {scanResult.duplicateGroups.map((grp) => (
                      <div key={grp.signature} className="px-5 py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-4">
                          <p className="text-sm font-medium text-[#f4f6fa] truncate">
                            {grp.name}{' '}
                            <span className="text-xs font-normal text-[#6c7587] tabular-nums">
                              × {grp.count}
                            </span>
                          </p>
                          <span className="text-xs font-mono text-[#f59e0b] shrink-0 tabular-nums">
                            +{formatBytes(grp.wastedSize)}
                          </span>
                        </div>
                        <p className="text-xs text-[#6c7587] truncate">{grp.paths.join('  ·  ')}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'network' && (
        <div className="space-y-6 animate-view-enter">
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#f4f6fa]">Hızlı DNS Seçici</h2>
              <p className="text-sm text-[#9ba4b5] mt-0.5">
                Seçtiğiniz DNS profili otomatik olarak kurulum betiğinize eklenir. Tek tıkla komutunu da kopyalayabilirsiniz.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {DNS_PRESETS.map((dns) => {
                const active = selectedDnsId === dns.id;
                return (
                  <div
                    key={dns.id}
                    className={`p-5 rounded-2xl flex flex-col justify-between gap-4 transition-colors ${
                      active
                        ? 'bg-[#151e30] border border-[#3b82f6]/55'
                        : 'bg-[#13161d] hover:bg-[#1a1f28] hairline'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-mono text-[#6c7587] tabular-nums">
                        {dns.primary} · {dns.secondary}
                      </p>
                      <h3 className="text-base font-semibold text-[#f4f6fa]">{dns.name}</h3>
                      <p className="text-xs leading-relaxed text-[#9ba4b5]">{dns.note}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDns(active ? null : dns.id);
                          onNotify(active ? `${dns.name} paketten çıkarıldı.` : `${dns.name} pakete eklendi.`);
                        }}
                        className={`flex-1 h-9 px-3 rounded-xl text-xs font-medium apple-press ${
                          active
                            ? 'bg-[#3b82f6] text-white'
                            : 'bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa]'
                        }`}
                      >
                        {active ? 'Pakette' : 'Pakete Ekle'}
                      </button>
                      {nativeBridge && (
                        <button
                          type="button"
                          disabled={runningKey !== null}
                          onClick={() =>
                            handleRunNativeCommand(dns.id, dns.powershellCommand, dns.name)
                          }
                          className="h-9 px-3 rounded-xl bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#4ade80] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap apple-press disabled:opacity-50"
                        >
                          {runningKey === dns.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          Uygula
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopySingleCommand(dns.powershellCommand, dns.name)}
                        aria-label={`${dns.name} komutunu kopyala`}
                        className="h-9 w-9 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-[#d1d1d6] inline-flex items-center justify-center apple-press"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {nativeBridge && (
            <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
              <div className="px-6 py-4 hairline-b flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#f4f6fa]">
                    Windows Başlangıç Programları
                  </h2>
                  <p className="text-xs text-[#6c7587] mt-0.5">
                    Devre dışı bırakılan kayıtlar silinmez; istediğiniz zaman yeniden etkinleştirebilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={startupLoading}
                  onClick={loadStartupItems}
                  className="h-8 px-3 rounded-lg bg-[#1a1f28] hover:bg-[#222834] text-xs font-medium text-[#d1d1d6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 apple-press disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${startupLoading ? 'animate-spin' : ''}`} />
                  Yenile
                </button>
              </div>

              {startupError ? (
                <div className="px-6 py-5 text-xs text-[#f59e0b]">{startupError}</div>
              ) : startupLoading && startupItems.length === 0 ? (
                <div className="px-6 py-6 text-xs text-[#6c7587] inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Başlangıç kayıtları taranıyor...
                </div>
              ) : startupItems.length === 0 ? (
                <div className="px-6 py-6 text-xs text-[#6c7587]">
                  HKCU / HKLM Run altında kayıtlı başlangıç programı bulunamadı.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {startupItems.map((item) => {
                    const key = `${item.scope}:${item.name}`;
                    const busy = togglingStartupKey === key;
                    return (
                      <div
                        key={key}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#1a1f28] transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm font-medium truncate ${
                                item.enabled ? 'text-[#f4f6fa]' : 'text-[#6c7587] line-through'
                              }`}
                            >
                              {item.name}
                            </span>
                            <span className="text-[11px] font-mono text-[#6c7587] shrink-0">
                              {item.scope}
                            </span>
                          </div>
                          <p className="text-xs font-mono text-[#6c7587] truncate">
                            {item.command}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={togglingStartupKey !== null}
                          onClick={() => handleToggleStartupItem(item)}
                          className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 self-start sm:self-center apple-press disabled:opacity-50 inline-flex items-center gap-1.5 ${
                            item.enabled
                              ? 'bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa]'
                              : 'bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#4ade80]'
                          }`}
                        >
                          {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                          {item.enabled ? 'Devre Dışı' : 'Etkinleştir'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <section className="rounded-2xl bg-[#13161d] hairline overflow-hidden">
            <div className="px-6 py-4 hairline-b">
              <h2 className="text-base font-semibold text-[#f4f6fa]">
                Başlangıç ve Ağ Onarım Komutları
              </h2>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {STARTUP_NETWORK_TOOLS.map((tool) => (
                <div
                  key={tool.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#1a1f28] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">{tool.title}</h3>
                    <p className="text-xs text-[#9ba4b5]">{tool.description}</p>
                    <p className="text-xs font-mono text-[#6c7587] pt-1 break-all">{tool.command}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                    {nativeBridge && (
                      <button
                        type="button"
                        disabled={runningKey !== null}
                        onClick={() => handleRunNativeCommand(tool.id, tool.command, tool.title)}
                        className="h-9 px-3.5 rounded-xl bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-xs font-medium text-[#4ade80] inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                      >
                        {runningKey === tool.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        {runningKey === tool.id ? 'Çalışıyor' : 'Çalıştır'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopySingleCommand(tool.command, tool.title)}
                      className="h-9 px-3.5 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-xs font-medium text-[#f4f6fa] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Kopyala
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
