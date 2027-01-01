import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  ScanSearch,
  Search,
  Trash2,
} from 'lucide-react';
import { APP_CATEGORIES, CORE_DRIVER_IDS, DRIVER_CATEGORIES } from '../data/catalog';
import type { CatalogItem, ItemKind } from '../types';
import { getNativeBridge } from '../utils/native';
import { extractDomain } from '../utils/system';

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
  onEditItem,
  onDeleteItem,
  onNotify,
}: CatalogViewProps) {
  const nativeBridge = getNativeBridge();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Tümü');
  const [filterMode, setFilterMode] = useState<'all' | 'selected' | 'custom'>('all');
  const [sortMode, setSortMode] = useState<'default' | 'recommended' | 'name' | 'category'>('default');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [scanningInstalled, setScanningInstalled] = useState(false);
  const [wingetMissing, setWingetMissing] = useState(false);
  const [installingWingetCli, setInstallingWingetCli] = useState(false);

  const categories = kind === 'driver' ? DRIVER_CATEGORIES : APP_CATEGORIES;
  const scopedItems = useMemo(() => items.filter((item) => item.kind === kind), [items, kind]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const matched = scopedItems.filter((item) => {
      if (activeCategory !== 'Tümü' && item.category !== activeCategory) return false;
      if (filterMode === 'selected' && !selectedIds.includes(item.id)) return false;
      if (filterMode === 'custom' && !item.isCustom) return false;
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
  }, [scopedItems, activeCategory, filterMode, sortMode, query, selectedIds]);

  const title = kind === 'driver' ? 'Sürücüler ve Çalışma Zamanları' : 'Uygulamalar';
  const subtitle =
    kind === 'driver'
      ? 'Ekran kartı, yonga seti, ses/ağ ve zorunlu Windows bileşenlerine doğrudan üreticinin resmi sitesinden ulaşın.'
      : 'Temel masaüstü yazılımlarını resmi sitelerinden indirin veya Winget destekli öğeleri tek betikte kurun.';

  const customCount = scopedItems.filter((i) => i.isCustom).length;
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
    const cmd = `winget install --id "${item.wingetId}" --exact`;
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify(`${item.name} Winget komutu kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleNativeInstall(item: CatalogItem) {
    if (!nativeBridge || !item.wingetId || installingId) return;
    setInstallingId(item.id);
    try {
      const res = await nativeBridge.installWinget(item.wingetId);
      if (res.ok) {
        setWingetMissing(false);
        onMarkInstalled(item.id);
        onNotify(`${item.name} başarıyla kuruldu.`);
      } else {
        const msg = res.stderr || res.stdout || `Hata kodu: ${res.code}`;
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(msg)) {
          setWingetMissing(true);
          onNotify('Winget bulunamadı. Yukarıdaki "Winget’i Otomatik Kur" butonuna tıklayın.');
        } else {
          onNotify(`${item.name} kurulamadı: ${msg.slice(0, 90)}`);
        }
      }
    } finally {
      setInstallingId(null);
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

  async function handleScanInstalled() {
    if (!nativeBridge || scanningInstalled) return;
    setScanningInstalled(true);
    try {
      const res = await nativeBridge.listInstalledWinget();
      if (!res.ok) {
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(res.error || '')) {
          setWingetMissing(true);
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

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            {title}
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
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

            <select
              aria-label="Sıralama ölçütü"
              value={sortMode}
              onChange={(e) =>
                setSortMode(e.target.value as 'default' | 'recommended' | 'name' | 'category')
              }
              className="h-10 px-4 rounded-full kp-panel text-xs font-medium text-[#f5f5f7] focus:border-[#0a84ff] focus:outline-none cursor-pointer"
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
        <div className="py-16 px-6 rounded-[22px] kp-panel text-center space-y-3">
          <p className="text-base font-medium text-[#f5f5f7]">Sonuç bulunamadı</p>
          <p className="text-sm text-[#98989d] max-w-sm mx-auto">
            Arama veya filtre kriterlerinizi değiştirin ya da bu {kind === 'driver' ? 'sürücüyü' : 'uygulamayı'} kendi bağlantınızla ekleyin.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="h-9 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 apple-press"
          >
            <Plus className="w-3.5 h-3.5" />
            Yeni Öğe Ekle
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item, idx) => {
            const isSelected = selectedIds.includes(item.id);
            const isInstalled = installedIds.includes(item.id);
            const domain = extractDomain(item.officialUrl);
            const staggerClass = `stagger-${Math.min(idx, 10)}`;

            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between p-5 rounded-[22px] transition-all duration-200 animate-stagger-in ${staggerClass} kp-surface-lift ${
                  isSelected
                    ? 'kp-panel-active'
                    : 'kp-panel kp-surface-hover'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Meta & Select Checkbox */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-[#636366] truncate">
                        {item.category} · {item.publisher}
                        {item.isCustom ? ' · Özel' : ''}
                      </p>
                      <h3 className="text-[16px] font-semibold text-[#f5f5f7] leading-snug">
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
                          ? 'bg-[#0a84ff] text-white'
                          : 'bg-[#2c2c2e] text-transparent hover:text-[#98989d]'
                      }`}
                    >
                      <Check
                        key={isSelected ? 'on' : 'off'}
                        className={`w-3.5 h-3.5 stroke-[2.5] ${isSelected ? 'animate-pop' : ''}`}
                      />
                    </button>
                  </div>

                  <p className="text-sm leading-relaxed text-[#98989d] line-clamp-2">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-2 text-xs text-[#636366] min-w-0">
                    <span className="truncate font-mono">{domain}</span>
                    {item.versionNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{item.versionNote}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="flex items-center justify-between gap-2 pt-4 mt-4 hairline-t">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={item.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-3.5 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                    >
                      Resmi Site
                      <ExternalLink className="w-3 h-3 text-[#98989d]" />
                    </a>
                    {nativeBridge && item.wingetId && (
                      <button
                        type="button"
                        disabled={installingId !== null}
                        onClick={() => handleNativeInstall(item)}
                        className="h-8 px-3 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap apple-press"
                      >
                        {installingId === item.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        {installingId === item.id ? 'Kuruluyor' : 'Kur'}
                      </button>
                    )}
                    {item.wingetId && (
                      <button
                        type="button"
                        onClick={() => handleCopyWinget(item)}
                        title={`Winget komutunu kopyala: ${item.wingetId}`}
                        aria-label={`${item.name} Winget komutunu kopyala`}
                        className="h-8 w-8 rounded-full text-[#98989d] hover:text-[#f5f5f7] hover:bg-[#2c2c2e] inline-flex items-center justify-center apple-press"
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
    </div>
  );
}
