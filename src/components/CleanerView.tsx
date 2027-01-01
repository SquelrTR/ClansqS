import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderSearch,
  Loader2,
  Play,
  Trash2,
} from 'lucide-react';
import { DNS_PRESETS, OPTIMIZATION_TWEAKS, STARTUP_NETWORK_TOOLS } from '../data/catalog';
import type { AnalyzedFileEntry, FolderScanResult, TweakGroup } from '../types';
import { getNativeBridge } from '../utils/native';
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
  const [subTab, setSubTab] = useState<'tweaks' | 'analyzer' | 'network'>('tweaks');
  const [activeGroup, setActiveGroup] = useState<'Tümü' | TweakGroup>('Tümü');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<FolderScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const visibleTweaks = useMemo(() => {
    if (activeGroup === 'Tümü') return OPTIMIZATION_TWEAKS;
    return OPTIMIZATION_TWEAKS.filter((t) => t.group === activeGroup);
  }, [activeGroup]);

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
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f5f5f7]">
            Temizlik ve Optimizasyon
          </h1>
          <p className="text-sm text-[#a1a1a6] max-w-2xl">
            Güvenli Windows temizlik ve performans ayarlarını betiğinize ekleyin ya da kendi bilgisayarınızdaki bir klasörü yerel olarak analiz edin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141416] hairline self-start">
          <button
            type="button"
            onClick={() => setSubTab('tweaks')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'tweaks'
                ? 'bg-[#252529] text-[#f5f5f7]'
                : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
            }`}
          >
            Windows Ayarları
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analyzer')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'analyzer'
                ? 'bg-[#252529] text-[#f5f5f7]'
                : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
            }`}
          >
            Klasör Analizi
          </button>
          <button
            type="button"
            onClick={() => setSubTab('network')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'network'
                ? 'bg-[#252529] text-[#f5f5f7]'
                : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
            }`}
          >
            Başlangıç & Ağ
          </button>
        </div>
      </div>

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
                    ? 'bg-[#f5f5f7] text-black'
                    : 'text-[#a1a1a6] hover:text-[#f5f5f7] hover:bg-[#1c1c1e]'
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
                      ? 'bg-[#171c26] border border-[#0a84ff]/50'
                      : 'bg-[#141416] hover:bg-[#1a1a1e] hairline'
                  }`}
                >
                  <div className="p-5 flex items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs text-[#76767d]">
                        {tweak.group} ·{' '}
                        <span
                          className={
                            tweak.risk === 'Güvenli' ? 'text-[#30d158]' : 'text-[#ff9f0a]'
                          }
                        >
                          {tweak.risk}
                        </span>
                        {tweak.requiresAdmin ? ' · Yönetici gerekir' : ''}
                      </p>
                      <h3 className="text-[16px] font-semibold text-[#f5f5f7]">
                        {tweak.title}
                      </h3>
                      <p className="text-sm text-[#a1a1a6] leading-relaxed">
                        {tweak.description}
                      </p>
                      <p className="text-xs text-[#76767d] pt-0.5">Etki: {tweak.impact}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : tweak.id)}
                        aria-label={expanded ? 'Komutu gizle' : 'Komutu göster'}
                        className="h-9 px-3 rounded-xl bg-[#252529] hover:bg-[#323237] text-xs font-medium text-[#d1d1d6] inline-flex items-center gap-1 whitespace-nowrap apple-press"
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
                          className="h-9 px-3 rounded-xl bg-[#30d158]/15 hover:bg-[#30d158]/25 text-[#5ee080] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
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
                            ? 'bg-[#0a84ff] text-white'
                            : 'bg-[#252529] text-[#f5f5f7] hover:bg-[#323237]'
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
                        <span className="text-xs text-[#76767d]">Şeffaf PowerShell Komutu</span>
                        <button
                          type="button"
                          onClick={() => handleCopySingleCommand(tweak.powershellCommand, tweak.title)}
                          className="text-xs font-medium text-[#0a84ff] hover:text-[#3399ff] inline-flex items-center gap-1"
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
          <div className="p-8 rounded-2xl bg-[#141416] hairline flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-lg font-semibold text-[#f5f5f7]">
                Yerel Klasör Boyutu ve Kopya Dosya Tarayıcısı
              </h2>
              <p className="text-sm text-[#a1a1a6] leading-relaxed">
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
                className="h-11 px-5 rounded-full bg-[#0a84ff] hover:bg-[#3399ff] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press disabled:opacity-50"
              >
                <FolderSearch className="w-4 h-4" />
                {scanning ? 'Taranıyor...' : 'Klasör Seç'}
              </button>
              {scanResult && (
                <button
                  type="button"
                  onClick={() => setScanResult(null)}
                  aria-label="Analiz sonucunu temizle"
                  className="h-11 w-11 rounded-full bg-[#252529] hover:bg-[#323237] text-[#a1a1a6] hover:text-white inline-flex items-center justify-center apple-press"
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 px-6 rounded-2xl bg-[#141416] hairline">
                <div>
                  <p className="text-xs text-[#a1a1a6]">Klasör ve Dosya Sayısı</p>
                  <p className="text-xl font-semibold text-[#f5f5f7] mt-1 tabular-nums">
                    {scanResult.totalFiles.toLocaleString('tr-TR')} dosya
                  </p>
                  <p className="text-xs text-[#76767d] truncate">{scanResult.folderName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#a1a1a6]">Toplam Boyut</p>
                  <p className="text-xl font-semibold text-[#f5f5f7] mt-1 tabular-nums">
                    {formatBytes(scanResult.totalSize)}
                  </p>
                  <p className="text-xs text-[#76767d]">Yerel disk taraması</p>
                </div>
                <div>
                  <p className="text-xs text-[#a1a1a6]">Olası Kopya Dosya Alanı</p>
                  <p className="text-xl font-semibold text-[#ff9f0a] mt-1 tabular-nums">
                    {formatBytes(totalWastedDuplicates)}
                  </p>
                  <p className="text-xs text-[#76767d] tabular-nums">
                    {scanResult.duplicateGroups.length} kopya grubu
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Largest Files */}
                <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f5f5f7]">En Büyük Dosyalar</h3>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {scanResult.largestFiles.map((file) => (
                      <div
                        key={file.path}
                        className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#1a1a1e] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm text-[#f5f5f7] truncate">{file.name}</p>
                          <p className="text-xs text-[#76767d] truncate">{file.path}</p>
                        </div>
                        <span className="text-xs font-mono text-[#d1d1d6] shrink-0 tabular-nums">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Extension Breakdown */}
                <section className="rounded-2xl bg-[#141416] hairline overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f5f5f7]">Dosya Türü Dağılımı</h3>
                  </div>
                  <div className="p-5 space-y-4">
                    {scanResult.extensionBreakdown.map((item) => {
                      const widthPct = Math.max(3, Math.round((item.size / maxExtSize) * 100));
                      return (
                        <div key={item.ext} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[#f5f5f7]">
                              {item.ext}{' '}
                              <span className="font-sans text-[#76767d]">({item.count} dosya)</span>
                            </span>
                            <span className="font-mono text-[#a1a1a6] tabular-nums">
                              {formatBytes(item.size)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0a84ff] animate-bar-grow"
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
                <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
                  <div className="px-5 py-3.5 hairline-b">
                    <h3 className="text-sm font-semibold text-[#f5f5f7]">
                      Olası Kopya Dosyalar (Aynı Ad ve Boyut)
                    </h3>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {scanResult.duplicateGroups.map((grp) => (
                      <div key={grp.signature} className="px-5 py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-4">
                          <p className="text-sm font-medium text-[#f5f5f7] truncate">
                            {grp.name}{' '}
                            <span className="text-xs font-normal text-[#76767d] tabular-nums">
                              × {grp.count}
                            </span>
                          </p>
                          <span className="text-xs font-mono text-[#ff9f0a] shrink-0 tabular-nums">
                            +{formatBytes(grp.wastedSize)}
                          </span>
                        </div>
                        <p className="text-xs text-[#76767d] truncate">{grp.paths.join('  ·  ')}</p>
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
              <h2 className="text-lg font-semibold text-[#f5f5f7]">Hızlı DNS Seçici</h2>
              <p className="text-sm text-[#a1a1a6] mt-0.5">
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
                        ? 'bg-[#171c26] border border-[#0a84ff]/55'
                        : 'bg-[#141416] hover:bg-[#1a1a1e] hairline'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-mono text-[#76767d] tabular-nums">
                        {dns.primary} · {dns.secondary}
                      </p>
                      <h3 className="text-base font-semibold text-[#f5f5f7]">{dns.name}</h3>
                      <p className="text-xs leading-relaxed text-[#a1a1a6]">{dns.note}</p>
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
                            ? 'bg-[#0a84ff] text-white'
                            : 'bg-[#252529] hover:bg-[#323237] text-[#f5f5f7]'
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
                          className="h-9 px-3 rounded-xl bg-[#30d158]/15 hover:bg-[#30d158]/25 text-[#5ee080] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap apple-press disabled:opacity-50"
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
                        className="h-9 w-9 rounded-xl bg-[#252529] hover:bg-[#323237] text-[#d1d1d6] inline-flex items-center justify-center apple-press"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
            <div className="px-6 py-4 hairline-b">
              <h2 className="text-base font-semibold text-[#f5f5f7]">
                Başlangıç ve Ağ Onarım Komutları
              </h2>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {STARTUP_NETWORK_TOOLS.map((tool) => (
                <div
                  key={tool.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#1a1a1e] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-[#f5f5f7]">{tool.title}</h3>
                    <p className="text-xs text-[#a1a1a6]">{tool.description}</p>
                    <p className="text-xs font-mono text-[#76767d] pt-1 break-all">{tool.command}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                    {nativeBridge && (
                      <button
                        type="button"
                        disabled={runningKey !== null}
                        onClick={() => handleRunNativeCommand(tool.id, tool.command, tool.title)}
                        className="h-9 px-3.5 rounded-xl bg-[#30d158]/15 hover:bg-[#30d158]/25 text-xs font-medium text-[#5ee080] inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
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
                      className="h-9 px-3.5 rounded-xl bg-[#252529] hover:bg-[#323237] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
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
