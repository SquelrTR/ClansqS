import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScanSearch,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { APP_CATEGORIES, CORE_DRIVER_IDS, DRIVER_CATEGORIES } from '../data/catalog';
import type { CatalogItem, ItemKind } from '../types';
import { getNativeBridge, type WingetSearchResultItem } from '../utils/native';
import { buildPowerShellScript, triggerFileDownload } from '../utils/scripts';
import { extractDomain } from '../utils/system';
import { dispatchGameReaction } from './GamerMascot';

interface CatalogViewProps {
  kind: ItemKind;
  items: CatalogItem[];
  selectedIds: string[];
  installedIds: string[];
  onToggleSelect: (id: string) => void;
  onToggleInstalled: (id: string) => void;
  onMarkInstalled: (id: string) => void;
  onSelectVisible: (ids: string[]) => void;
  onAddNew: () => void;
  onAddQuickItem?: (item: CatalogItem) => void;
  onEditItem: (item: CatalogItem) => void;
  onDeleteItem: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function CatalogView({
  kind,
  items,
  selectedIds,
  installedIds,
  onToggleSelect,
  onToggleInstalled,
  onMarkInstalled,
  onSelectVisible,
  onAddNew,
  onAddQuickItem,
  onEditItem,
  onDeleteItem,
  onNotify,
}: CatalogViewProps) {
  const nativeBridge = getNativeBridge();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Tümü');
  const [filterMode, setFilterMode] = useState<'all' | 'selected' | 'custom'>('all');
  const [licenseFilter, setLicenseFilter] = useState<'all' | 'licensed' | 'free'>('all');
  const [sortMode, setSortMode] = useState<'default' | 'recommended' | 'name' | 'category'>('default');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installErrors, setInstallErrors] = useState<Record<string, string>>({});
  const [scanningInstalled, setScanningInstalled] = useState(false);
  const [wingetMissing, setWingetMissing] = useState(false);
  const [wingetSourceError, setWingetSourceError] = useState(false);
  const [installingWingetCli, setInstallingWingetCli] = useState(false);
  const [repairingSource, setRepairingSource] = useState(false);

  // Batch queue install state right inside catalog
  const [batchProgress, setBatchProgress] = useState<{
    active: boolean;
    currentName: string;
    done: number;
    total: number;
    ok: number;
    err: number;
  } | null>(null);
  const batchCancelRef = useRef(false);

  // Live WinGet Repository Search
  const [wingetQuery, setWingetQuery] = useState('');
  const [searchingWinget, setSearchingWinget] = useState(false);
  const [wingetResults, setWingetResults] = useState<WingetSearchResultItem[]>([]);
  const [wingetSearched, setWingetSearched] = useState(false);
  const [installingRepoId, setInstallingRepoId] = useState<string | null>(null);

  const categories = kind === 'driver' ? DRIVER_CATEGORIES : APP_CATEGORIES;
  const scopedItems = useMemo(() => items.filter((item) => item.kind === kind), [items, kind]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const matched = scopedItems.filter((item) => {
      if (activeCategory !== 'Tümü' && item.category !== activeCategory) return false;
      if (filterMode === 'selected' && !selectedIds.includes(item.id)) return false;
      if (filterMode === 'custom' && !item.isCustom) return false;
      if (kind === 'app' && licenseFilter === 'licensed' && item.licenseType !== 'Lisanslı / Ticari') {
        return false;
      }
      if (kind === 'app' && licenseFilter === 'free' && item.licenseType === 'Lisanslı / Ticari') {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLocaleLowerCase('tr-TR').includes(q) ||
        item.publisher.toLocaleLowerCase('tr-TR').includes(q) ||
        item.category.toLocaleLowerCase('tr-TR').includes(q) ||
        item.description.toLocaleLowerCase('tr-TR').includes(q) ||
        (item.wingetId?.toLowerCase().includes(q) ?? false)
      );
    });
    if (sortMode === 'default') return matched;
    return [...matched].sort((a, b) => {
      if (sortMode === 'recommended') {
        const ra = a.recommended ? 0 : 1;
        const rb = b.recommended ? 0 : 1;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name, 'tr-TR');
      }
      if (sortMode === 'category') {
        const c = a.category.localeCompare(b.category, 'tr-TR');
        if (c !== 0) return c;
        return a.name.localeCompare(b.name, 'tr-TR');
      }
      return a.name.localeCompare(b.name, 'tr-TR');
    });
  }, [scopedItems, activeCategory, filterMode, licenseFilter, kind, sortMode, query, selectedIds]);

  const title = kind === 'driver' ? 'Sürücüler ve Çalışma Zamanları' : 'Uygulamalar';
  const subtitle =
    kind === 'driver'
      ? 'Ekran kartı, yonga seti, ses/ağ ve zorunlu Windows bileşenlerine doğrudan üreticinin resmi sitesinden ulaşın veya Winget ile kurun.'
      : 'Temel masaüstü yazılımlarını tek tıkla kurun, seçip toplu yükleyin veya WinGet deposunda istediğiniz programı arayın.';

  const customCount = scopedItems.filter((i) => i.isCustom).length;
  const selectedScopedWinget = scopedItems.filter(
    (i) => selectedIds.includes(i.id) && Boolean(i.wingetId?.trim())
  );

  const missingCoreDrivers =
    kind === 'driver'
      ? items.filter(
          (i) =>
            CORE_DRIVER_IDS.includes(i.id) &&
            !selectedIds.includes(i.id) &&
            !installedIds.includes(i.id)
        )
      : [];

  async function handleCopyWinget(item: CatalogItem) {
    if (!item.wingetId) return;
    const cmd = `winget install --id "${item.wingetId}" --exact --accept-package-agreements --accept-source-agreements`;
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify(`${item.name} Winget komutu kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleOpenOfficialUrl(item: CatalogItem, e?: React.MouseEvent) {
    if (nativeBridge) {
      if (e) e.preventDefault();
      const res = await nativeBridge.openExternal(item.officialUrl);
      if (res.ok) {
        onNotify(`${item.name} resmi indirme sayfası tarayıcıda açılıyor.`);
      } else {
        onNotify(res.error || 'Bağlantı açılamadı.');
      }
    }
  }

  function handleDownloadSingleScript(item: CatalogItem) {
    const ps = buildPowerShellScript([item], [], { openManualDrivers: true });
    const safeName = item.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'uygulama';
    triggerFileDownload(`kur-${safeName}.ps1`, ps);
    onNotify(`${item.name} için tek tıkla PowerShell kurulum dosyası indirildi.`);
  }

  async function handleNativeInstall(item: CatalogItem) {
    if (!nativeBridge || !item.wingetId || installingId || batchProgress?.active) return;
    setInstallingId(item.id);
    setInstallErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      const res = await nativeBridge.installWinget(item.wingetId);
      if (res.ok) {
        setWingetMissing(false);
        setWingetSourceError(false);
        onMarkInstalled(item.id);
        onNotify(
          res.alreadyInstalled
            ? `${item.name} bilgisayarda zaten kurulu.`
            : `${item.name} başarıyla kuruldu.`
        );
      } else {
        const msg = res.stderr || res.stdout || `Hata kodu: ${res.code}`;
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(msg)) {
          setWingetMissing(true);
          onNotify('Winget bulunamadı. "Winget’i Otomatik Kur" butonunu kullanın.');
        } else {
          if (/kaynak|source/i.test(msg)) setWingetSourceError(true);
          setInstallErrors((prev) => ({ ...prev, [item.id]: msg.slice(0, 120) }));
          onNotify(`${item.name} kurulamadı: ${msg.slice(0, 85)}`);
        }
      }
    } finally {
      setInstallingId(null);
    }
  }

  async function handleBatchInstallSelected() {
    if (!nativeBridge || batchProgress?.active || selectedScopedWinget.length === 0) return;
    batchCancelRef.current = false;
    const total = selectedScopedWinget.length;
    let ok = 0;
    let err = 0;
    setBatchProgress({
      active: true,
      currentName: selectedScopedWinget[0].name,
      done: 0,
      total,
      ok: 0,
      err: 0,
    });

    for (let i = 0; i < total; i += 1) {
      if (batchCancelRef.current) break;
      const item = selectedScopedWinget[i];
      setInstallingId(item.id);
      setBatchProgress({ active: true, currentName: item.name, done: i, total, ok, err });
      const res = await nativeBridge.installWinget(item.wingetId!);
      if (res.ok) {
        ok += 1;
        onMarkInstalled(item.id);
      } else {
        err += 1;
        const msg = res.stderr || res.stdout || `Kod ${res.code}`;
        if (res.wingetMissing) setWingetMissing(true);
        setInstallErrors((prev) => ({ ...prev, [item.id]: msg.slice(0, 120) }));
      }
      setBatchProgress({ active: true, currentName: item.name, done: i + 1, total, ok, err });
    }

    setInstallingId(null);
    setBatchProgress(null);
    onNotify(
      batchCancelRef.current
        ? `Toplu kurulum durduruldu (${ok} kuruldu).`
        : err === 0
          ? `${ok} öğe başarıyla kuruldu.`
          : `Tamamlandı: ${ok} başarılı, ${err} hata.`
    );
    if (ok > 0) {
      dispatchGameReaction(
        'Envanter Tamamlandı',
        `${ok} paket cephaneliğe eklendi! Şimdi oyuna hazırsın.`,
        'mina'
      );
    }
  }

  async function handleInstallWingetCli() {
    if (!nativeBridge || installingWingetCli) return;
    setInstallingWingetCli(true);
    try {
      const res = await nativeBridge.installWingetCli();
      if (res.ok) {
        setWingetMissing(false);
        onNotify('Winget başarıyla kuruldu! Şimdi istediğiniz uygulamayı kurabilirsiniz.');
      } else {
        onNotify(res.error || 'Winget otomatik kurulamadı.');
      }
    } finally {
      setInstallingWingetCli(false);
    }
  }

  async function handleRepairWingetSource() {
    if (!nativeBridge || repairingSource) return;
    setRepairingSource(true);
    try {
      const res = await nativeBridge.repairWingetSource();
      if (res.ok) {
        setWingetSourceError(false);
        onNotify('Winget paket kaynağı yenilendi. Kurulumu tekrar deneyebilirsiniz.');
      } else {
        if (res.wingetMissing) setWingetMissing(true);
        onNotify(res.error || 'Winget kaynağı onarılamadı.');
      }
    } finally {
      setRepairingSource(false);
    }
  }

  async function handleScanInstalled() {
    if (!nativeBridge || scanningInstalled) return;
    setScanningInstalled(true);
    try {
      const res = await nativeBridge.listInstalledWinget();
      if (!res.ok) {
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(res.error || '')) {
          setWingetMissing(true);
        } else {
          setWingetSourceError(true);
        }
        onNotify(res.error || 'Yüklü uygulamalar taranamadı (Winget gerekli).');
        return;
      }
      setWingetMissing(false);
      const installedSet = new Set(res.ids.map((id) => id.trim().toLowerCase()));
      let matchedCount = 0;
      scopedItems.forEach((item) => {
        if (item.wingetId && installedSet.has(item.wingetId.trim().toLowerCase())) {
          matchedCount += 1;
          if (!installedIds.includes(item.id)) {
            onMarkInstalled(item.id);
          }
        }
      });
      onNotify(
        matchedCount > 0
          ? `${matchedCount} yüklü ${kind === 'driver' ? 'bileşen' : 'uygulama'} otomatik işaretlendi.`
          : 'Katalogdaki Winget öğelerinden bilgisayarda yüklü eşleşme bulunamadı.'
      );
    } catch {
      onNotify('Yüklü uygulamalar taranırken hata oluştu.');
    } finally {
      setScanningInstalled(false);
    }
  }

  async function handleSearchWingetRepo(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!nativeBridge || searchingWinget) return;
    const term = wingetQuery.trim() || query.trim();
    if (term.length < 2) {
      onNotify('WinGet deposunda aramak için en az 2 harf yazın.');
      return;
    }
    setSearchingWinget(true);
    try {
      const res = await nativeBridge.searchWinget(term);
      setWingetSearched(true);
      if (res.ok) {
        setWingetResults(res.items);
        if (res.items.length === 0) onNotify(`"${term}" için WinGet deposunda sonuç bulunamadı.`);
      } else {
        if (res.wingetMissing) setWingetMissing(true);
        onNotify(res.error || 'WinGet araması tamamlanamadı.');
      }
    } finally {
      setSearchingWinget(false);
    }
  }

  async function handleInstallWingetRepoItem(pkg: WingetSearchResultItem) {
    if (!nativeBridge || installingRepoId || batchProgress?.active) return;
    setInstallingRepoId(pkg.id);
    try {
      const res = await nativeBridge.installWinget(pkg.id);
      if (res.ok) {
        onNotify(`${pkg.name} başarıyla kuruldu.`);
      } else {
        if (res.wingetMissing) setWingetMissing(true);
        onNotify(`${pkg.name} kurulamadı: ${(res.stderr || res.stdout || '').slice(0, 80)}`);
      }
    } finally {
      setInstallingRepoId(null);
    }
  }

  function handleSaveWingetRepoToCatalog(pkg: WingetSearchResultItem) {
    if (!onAddQuickItem) return;
    const newItem: CatalogItem = {
      id: `custom-wg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: pkg.name,
      publisher: pkg.id.split('.')[0] || 'WinGet',
      kind,
      category: kind === 'driver' ? 'Çalışma Zamanı' : 'Yardımcı',
      description: `Microsoft WinGet deposundan eklenen paket (${pkg.id}).`,
      officialUrl: `https://winstall.app/apps/${encodeURIComponent(pkg.id)}`,
      wingetId: pkg.id,
      versionNote: pkg.version,
      isCustom: true,
    };
    onAddQuickItem(newItem);
  }

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            {title}
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          {nativeBridge && selectedScopedWinget.length > 0 && (
            <button
              type="button"
              disabled={batchProgress?.active || installingId !== null}
              onClick={handleBatchInstallSelected}
              className="h-10 px-4 rounded-full bg-[#30d158] hover:bg-[#34c759] text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Seçilileri Kur ({selectedScopedWinget.length})
            </button>
          )}
          {nativeBridge && (
            <button
              type="button"
              disabled={scanningInstalled}
              onClick={handleScanInstalled}
              className="h-10 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
            >
              {scanningInstalled ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanSearch className="w-3.5 h-3.5 text-[#0a84ff]" />
              )}
              {scanningInstalled ? 'Taranıyor...' : 'Yüklüleri Tara'}
            </button>
          )}
          <button
            type="button"
            onClick={onAddNew}
            className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
          >
            <Plus className="w-4 h-4" />
            {kind === 'driver' ? 'Sürücü Ekle' : 'Uygulama Ekle'}
          </button>
        </div>
      </div>

      {/* Live Batch Install Queue Progress */}
      {batchProgress && (
        <div className="p-5 rounded-[22px] kp-panel-active space-y-3 animate-modal-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Loader2 className="w-4 h-4 text-[#0a84ff] animate-spin shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#f5f5f7] truncate">
                  Kuruluyor: {batchProgress.currentName}
                </p>
                <p className="text-xs text-[#98989d] tabular-nums">
                  {batchProgress.done} / {batchProgress.total} tamamlandı · {batchProgress.ok} başarılı
                  {batchProgress.err > 0 ? ` · ${batchProgress.err} hata` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                batchCancelRef.current = true;
              }}
              className="h-8 px-3.5 rounded-full bg-[#ff453a]/20 hover:bg-[#ff453a]/30 text-[#ff6961] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Square className="w-3 h-3 fill-current" />
              Durdur
            </button>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="relative h-full rounded-full bg-[#0a84ff] transition-[width] duration-300 overflow-hidden"
              style={{
                width: `${Math.max(5, Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100))}%`,
              }}
            >
              <span className="kp-bar-shimmer" aria-hidden="true" />
            </div>
          </div>
        </div>
      )}

      {/* Winget Missing Auto-Repair Banner */}
      {nativeBridge && wingetMissing && (
        <div className="p-4 px-5 rounded-[22px] bg-[#2a1215] border border-[#ff453a]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-modal-enter">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-[#ff453a] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[#ff9b95]">
                Winget (Microsoft Uygulama Yükleyicisi) bu Windows’ta bulunamadı
              </p>
              <p className="text-xs text-[#d1c7c7]">
                Tek tıkla Microsoft’un resmi Winget paketini otomatik kurup yeniden deneyebilirsiniz.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={installingWingetCli}
            onClick={handleInstallWingetCli}
            className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
          >
            {installingWingetCli ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {installingWingetCli ? 'Winget Kuruluyor...' : 'Winget’i Otomatik Kur'}
          </button>
        </div>
      )}

      {/* Winget Source Index Repair Banner */}
      {nativeBridge && !wingetMissing && wingetSourceError && (
        <div className="p-4 px-5 rounded-[22px] bg-[#241b0c] border border-[#ff9f0a]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-modal-enter">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-[#ffd60a]">
              Winget paket dizini eski veya kilitli görünüyor
            </p>
            <p className="text-xs text-[#d1c7b0]">
              Kaynak veritabanını yenileyerek kurulum hatalarını otomatik giderebilirsiniz.
            </p>
          </div>
          <button
            type="button"
            disabled={repairingSource}
            onClick={handleRepairWingetSource}
            className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${repairingSource ? 'animate-spin' : ''}`} />
            {repairingSource ? 'Yenileniyor...' : 'Winget Kaynağını Onar'}
          </button>
        </div>
      )}

      {/* Missing Core Drivers Reminder */}
      {missingCoreDrivers.length > 0 && (
        <div className="p-4 px-5 rounded-[22px] bg-[#241b0c] border border-[#ff9f0a]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-[#ffd60a]">
              Eksik temel çalışma zamanı hatırlatması ({missingCoreDrivers.length})
            </p>
            <p className="text-xs text-[#d1c7b0]">
              {missingCoreDrivers.map((d) => d.name).join(' · ')} henüz seçili veya kurulu değil.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectVisible(missingCoreDrivers.map((d) => d.id))}
            className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
          >
            Eksikleri Pakete Ekle
          </button>
        </div>
      )}

      {/* Controls Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#636366] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                kind === 'driver'
                  ? 'Sürücü, üretici veya Winget ID ara...'
                  : 'Uygulama, yayıncı veya Winget ID ara...'
              }
              className="w-full h-10 pl-10 pr-4 rounded-full bg-[#141416] hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="flex items-center gap-1 p-1 rounded-full kp-panel">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                  filterMode === 'all'
                    ? 'bg-[#0a84ff] text-white'
                    : 'text-[#98989d] hover:text-[#f5f5f7]'
                }`}
              >
                Tümü ({scopedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('selected')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                  filterMode === 'selected'
                    ? 'bg-[#0a84ff] text-white'
                    : 'text-[#98989d] hover:text-[#f5f5f7]'
                }`}
              >
                Seçili
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('custom')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                  filterMode === 'custom'
                    ? 'bg-[#0a84ff] text-white'
                    : 'text-[#98989d] hover:text-[#f5f5f7]'
                }`}
              >
                Eklediklerim ({customCount})
              </button>
            </div>

            {kind === 'app' && (
              <select
                aria-label="Lisans filtresi"
                value={licenseFilter}
                onChange={(e) =>
                  setLicenseFilter(e.target.value as 'all' | 'licensed' | 'free')
                }
                className="h-10 pl-4 rounded-full kp-panel kp-select text-xs font-medium text-[#f5f5f7] focus:border-[#0a84ff] focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#141416]">Tüm Lisanslar</option>
                <option value="licensed" className="bg-[#141416]">Lisanslı / Ticari</option>
                <option value="free" className="bg-[#141416]">Ücretsiz / Freemium</option>
              </select>
            )}

            <select
              aria-label="Sıralama ölçütü"
              value={sortMode}
              onChange={(e) =>
                setSortMode(e.target.value as 'default' | 'recommended' | 'name' | 'category')
              }
              className="h-10 pl-4 rounded-full kp-panel kp-select text-xs font-medium text-[#f5f5f7] focus:border-[#0a84ff] focus:outline-none cursor-pointer"
            >
              <option value="default" className="bg-[#141416]">Varsayılan</option>
              <option value="recommended" className="bg-[#141416]">Önerilenler</option>
              <option value="name" className="bg-[#141416]">İsme Göre (A-Z)</option>
              <option value="category" className="bg-[#141416]">Kategori</option>
            </select>
          </div>
        </div>

        {/* Category Hairline Navigation */}
        <div className="flex items-center justify-between gap-4 overflow-x-auto pb-1 hairline-b">
          <div className="flex items-center gap-1">
            {['Tümü', ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeCategory === cat
                    ? 'border-[#0a84ff] text-[#f5f5f7]'
                    : 'border-transparent text-[#98989d] hover:text-[#f5f5f7]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectVisible(filtered.map((i) => i.id))}
              className="text-xs font-semibold text-[#0a84ff] hover:text-[#409cff] whitespace-nowrap shrink-0 pb-1"
            >
              Görünenleri Pakete Ekle
            </button>
          )}
        </div>
      </div>

      {/* Items Grid */}
      {filtered.length === 0 ? (
        <div className="py-14 px-6 rounded-[22px] kp-panel text-center space-y-3">
          <p className="text-base font-medium text-[#f5f5f7]">Katalogda eşleşme bulunamadı</p>
          <p className="text-sm text-[#98989d] max-w-md mx-auto">
            {nativeBridge
              ? 'Aradığınız program hazır listede yoksa aşağıdan WinGet Deposunda arayabilir veya kendi bağlantınızı ekleyebilirsiniz.'
              : 'Arama veya filtre kriterlerinizi değiştirin ya da bu öğeyi kendi bağlantınızla ekleyin.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {nativeBridge && query.trim().length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setWingetQuery(query.trim());
                  handleSearchWingetRepo();
                }}
                className="h-9 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-semibold inline-flex items-center gap-1.5 apple-press"
              >
                <Globe className="w-3.5 h-3.5 text-[#0a84ff]" />
                “{query.trim()}” için WinGet Deposunda Ara
              </button>
            )}
            <button
              type="button"
              onClick={onAddNew}
              className="h-9 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 apple-press"
            >
              <Plus className="w-3.5 h-3.5" />
              Yeni Öğe Ekle
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {filtered.map((item, idx) => {
            const isSelected = selectedIds.includes(item.id);
            const isInstalled = installedIds.includes(item.id);
            const domain = extractDomain(item.officialUrl);
            const staggerClass = `stagger-${Math.min(idx, 10)}`;
            const errMsg = installErrors[item.id];

            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between p-6 rounded-[24px] transition-all duration-200 animate-stagger-in ${staggerClass} kp-surface-lift ${
                  isSelected
                    ? 'apple-card border-[#0a84ff]/60 shadow-[0_18px_40px_-18px_rgba(10,132,255,0.45)]'
                    : 'apple-card hover:border-white/20'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Top Row: Meta & Select Checkbox */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-[#a1a1aa] font-medium truncate flex items-center gap-1.5">
                        <span>{item.category}</span>
                        <span aria-hidden="true" className="text-white/20">·</span>
                        <span className="truncate">{item.publisher}</span>
                        {item.licenseType === 'Lisanslı / Ticari' ? (
                          <>
                            <span aria-hidden="true" className="text-white/20">·</span>
                            <span className="text-[#0a84ff] font-semibold">Lisanslı</span>
                          </>
                        ) : null}
                        {item.isCustom ? (
                          <>
                            <span aria-hidden="true" className="text-white/20">·</span>
                            <span className="text-[#30d158]">Özel</span>
                          </>
                        ) : null}
                      </p>
                      <h3 className="text-lg font-semibold text-white tracking-tight leading-snug">
                        {item.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSelect(item.id)}
                      aria-label={isSelected ? `${item.name} paketten çıkar` : `${item.name} pakete ekle`}
                      aria-pressed={isSelected}
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors apple-press ${
                        isSelected
                          ? 'bg-[#0a84ff] text-white shadow-[0_2px_10px_rgba(10,132,255,0.5)]'
                          : 'bg-[#222228] border border-white/10 text-transparent hover:text-[#a1a1aa]'
                      }`}
                    >
                      <Check
                        key={isSelected ? 'on' : 'off'}
                        className={`w-3.5 h-3.5 stroke-[2.5] ${isSelected ? 'animate-pop' : ''}`}
                      />
                    </button>
                  </div>

                  <p className="text-sm leading-relaxed text-[#a1a1aa] line-clamp-2">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-2 text-xs text-[#71717a] min-w-0">
                    <span className="truncate font-mono">{domain}</span>
                    {item.versionNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{item.versionNote}</span>
                      </>
                    )}
                  </div>

                  {errMsg && (
                    <p className="text-[11px] text-[#ff6961] bg-[#2a1215]/80 border border-[#ff453a]/30 rounded-xl px-3 py-1.5 leading-snug">
                      {errMsg}
                    </p>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-4 mt-4 hairline-t">
                  <div className="flex flex-wrap items-center gap-2">
                    {nativeBridge && item.wingetId ? (
                      <button
                        type="button"
                        disabled={installingId !== null}
                        onClick={() => handleNativeInstall(item)}
                        className="h-8 px-4 apple-btn-primary disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-sm"
                      >
                        {installingId === item.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        {installingId === item.id ? 'Kuruluyor' : 'Kur'}
                      </button>
                    ) : !nativeBridge && item.wingetId ? (
                      <button
                        type="button"
                        onClick={() => handleDownloadSingleScript(item)}
                        title="Tek tıkla PowerShell kurulum dosyası (.ps1) indir"
                        className="h-8 px-4 apple-btn-primary text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-sm"
                      >
                        <Download className="w-3 h-3" />
                        Kur (.ps1)
                      </button>
                    ) : null}

                    <a
                      href={item.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => handleOpenOfficialUrl(item, e)}
                      className="h-8 px-3.5 apple-btn-secondary text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                    >
                      Resmi Site
                      <ExternalLink className="w-3 h-3 text-[#a1a1aa]" />
                    </a>

                    {item.wingetId && (
                      <button
                        type="button"
                        onClick={() => handleCopyWinget(item)}
                        title={`Winget komutunu kopyala: ${item.wingetId}`}
                        aria-label={`${item.name} Winget komutunu kopyala`}
                        className="h-8 w-8 apple-btn-secondary inline-flex items-center justify-center apple-press"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {item.isCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          aria-label={`${item.name} düzenle`}
                          className="h-8 w-8 rounded-full text-[#98989d] hover:text-[#f5f5f7] hover:bg-[#2c2c2e] inline-flex items-center justify-center apple-press"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`${item.name} sil`}
                          className="h-8 w-8 rounded-full text-[#98989d] hover:text-[#ff453a] hover:bg-[#2c2c2e] inline-flex items-center justify-center apple-press"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleInstalled(item.id)}
                      aria-pressed={isInstalled}
                      className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                        isInstalled
                          ? 'text-[#30d158] bg-[#30d158]/15'
                          : 'text-[#98989d] hover:text-[#f5f5f7] hover:bg-[#2c2c2e]'
                      }`}
                    >
                      {isInstalled ? 'Kuruldu' : 'İşaretle'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Live WinGet Repository Search Section (Desktop) */}
      {nativeBridge && (
        <section className="p-6 rounded-[24px] kp-panel space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0a84ff]" />
              Canlı Microsoft WinGet Deposunda Ara
            </h2>
            <p className="text-xs text-[#98989d]">
              Katalogda olmayan herhangi bir programı (ör. Blender, WinRAR, Telegram, Notion) doğrudan WinGet’ten arayıp tek tıkla kurun veya listenize ekleyin.
            </p>
          </div>

          <form onSubmit={handleSearchWingetRepo} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#636366] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={wingetQuery}
                onChange={(e) => setWingetQuery(e.target.value)}
                placeholder="WinGet paket adı girin (ör. blender, obs, telegram, putty)..."
                className="w-full h-10 pl-10 pr-4 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingWinget}
              className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press"
            >
              {searchingWinget ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              {searchingWinget ? 'Aranıyor...' : 'Depoda Ara'}
            </button>
          </form>

          {wingetSearched && wingetResults.length === 0 && !searchingWinget && (
            <p className="text-xs text-[#636366]">
              Eşleşen WinGet paketi bulunamadı. Daha kısa veya İngilizce paket adı deneyin.
            </p>
          )}

          {wingetResults.length > 0 && (
            <div className="divide-y divide-white/[0.06] rounded-2xl bg-black/60 hairline overflow-hidden">
              {wingetResults.map((pkg) => (
                <div
                  key={pkg.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#f5f5f7] truncate">{pkg.name}</p>
                    <p className="text-xs font-mono text-[#636366] truncate">
                      {pkg.id} · v{pkg.version}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    {onAddQuickItem && (
                      <button
                        type="button"
                        onClick={() => handleSaveWingetRepoToCatalog(pkg)}
                        className="h-8 px-3 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1 whitespace-nowrap apple-press"
                      >
                        <Plus className="w-3 h-3" />
                        Listeye Ekle
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={installingRepoId !== null || batchProgress?.active}
                      onClick={() => handleInstallWingetRepoItem(pkg)}
                      className="h-8 px-3.5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                    >
                      {installingRepoId === pkg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      {installingRepoId === pkg.id ? 'Kuruluyor' : 'Kur'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
