import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  LayoutGrid,
  ListChecks,
  RefreshCw,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_CHECKLIST,
  DNS_PRESETS,
  INITIAL_CATALOG,
  OPTIMIZATION_TWEAKS,
} from './data/catalog';
import { AddItemModal } from './components/AddItemModal';
import { CatalogView } from './components/CatalogView';
import { ChecklistView } from './components/ChecklistView';
import { CleanerView } from './components/CleanerView';
import { DiagnosticsView } from './components/DiagnosticsView';
import { MaintenanceView } from './components/MaintenanceView';
import { OverviewView } from './components/OverviewView';
import { PerformanceView } from './components/PerformanceView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { ScriptDrawer } from './components/ScriptDrawer';
import { SystemView } from './components/SystemView';
import {
  AUTO_UPDATE_STORAGE_KEY,
  UPDATE_REPO_STORAGE_KEY,
  UpdatesView,
} from './components/UpdatesView';
import type {
  AppUpdateInfo,
  CatalogItem,
  ChecklistGroup,
  ChecklistItem,
  ItemKind,
  NavSection,
  PresetPack,
} from './types';
import { getNativeBridge, isDesktopApp } from './utils/native';
import { triggerFileDownload } from './utils/scripts';

const STORAGE_KEYS = {
  customItems: 'kurulum-pro:custom-items:v1',
  selectedItems: 'kurulum-pro:selected-items:v1',
  installedItems: 'kurulum-pro:installed-items:v1',
  selectedTweaks: 'kurulum-pro:selected-tweaks:v1',
  customProfiles: 'kurulum-pro:custom-profiles:v1',
  customChecklist: 'kurulum-pro:custom-checklist:v1',
  completedChecklist: 'kurulum-pro:completed-checklist:v1',
  selectedDns: 'kurulum-pro:selected-dns:v1',
};

function loadJsonArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  shortLabel: string;
  group: 'Kurulum' | 'Sistem';
  icon: typeof LayoutGrid;
}[] = [
  { id: 'overview', label: 'Genel Bakış', shortLabel: 'Genel', group: 'Kurulum', icon: LayoutGrid },
  { id: 'apps', label: 'Uygulamalar', shortLabel: 'Uygulama', group: 'Kurulum', icon: Download },
  { id: 'drivers', label: 'Sürücüler', shortLabel: 'Sürücü', group: 'Kurulum', icon: HardDrive },
  { id: 'checklist', label: 'Kontrol Listesi', shortLabel: 'Liste', group: 'Kurulum', icon: ListChecks },
  { id: 'system', label: 'Sistem Özellikleri', shortLabel: 'Sistem', group: 'Sistem', icon: Cpu },
  { id: 'performance', label: 'Oyun & Performans', shortLabel: 'Performans', group: 'Sistem', icon: Gauge },
  { id: 'cleaner', label: 'Temizlik & Ağ', shortLabel: 'Temizlik', group: 'Sistem', icon: Sparkles },
  { id: 'maintenance', label: 'Bakım & Araçlar', shortLabel: 'Bakım', group: 'Sistem', icon: Wrench },
  { id: 'diagnostics', label: 'Donanım Testleri', shortLabel: 'Test', group: 'Sistem', icon: Activity },
  { id: 'updates', label: 'Güncellemeler', shortLabel: 'Güncelle', group: 'Sistem', icon: RefreshCw },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [customItems, setCustomItems] = useState<CatalogItem[]>(() =>
    loadJsonArray<CatalogItem>(STORAGE_KEYS.customItems, [])
  );
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_KEYS.selectedItems, [
      'app-chrome',
      'app-7zip',
      'app-everything',
      'drv-vcredist',
      'drv-dotnet',
    ])
  );
  const [installedItemIds, setInstalledItemIds] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_KEYS.installedItems, [])
  );
  const [selectedTweakIds, setSelectedTweakIds] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_KEYS.selectedTweaks, ['twk-temp-clean', 'twk-file-ext'])
  );
  const [customProfiles, setCustomProfiles] = useState<PresetPack[]>(() =>
    loadJsonArray<PresetPack>(STORAGE_KEYS.customProfiles, [])
  );
  const [customChecklist, setCustomChecklist] = useState<ChecklistItem[]>(() =>
    loadJsonArray<ChecklistItem>(STORAGE_KEYS.customChecklist, [])
  );
  const [completedChecklistIds, setCompletedChecklistIds] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_KEYS.completedChecklist, [])
  );
  const [selectedDnsId, setSelectedDnsId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.selectedDns) || null;
    } catch {
      return null;
    }
  });

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDefaultKind, setAddDefaultKind] = useState<ItemKind>('app');
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [scriptDrawerOpen, setScriptDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [availableAppUpdate, setAvailableAppUpdate] = useState<AppUpdateInfo | null>(null);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    try {
      const enabled = localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'false';
      const repo = localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || '';
      if (!enabled || !repo) return;
      bridge
        .checkAppUpdate(repo)
        .then((info) => {
          if (info.ok && info.hasUpdate) {
            setAvailableAppUpdate(info);
            setToast(`Yeni Kurulum Pro sürümü hazır: v${info.latestVersion}`);
          }
        })
        .catch(() => {});
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customItems, JSON.stringify(customItems));
    } catch {
      // Ignore
    }
  }, [customItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.selectedItems, JSON.stringify(selectedItemIds));
    } catch {
      // Ignore
    }
  }, [selectedItemIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.installedItems, JSON.stringify(installedItemIds));
    } catch {
      // Ignore
    }
  }, [installedItemIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.selectedTweaks, JSON.stringify(selectedTweakIds));
    } catch {
      // Ignore
    }
  }, [selectedTweakIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customProfiles, JSON.stringify(customProfiles));
    } catch {
      // Ignore
    }
  }, [customProfiles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customChecklist, JSON.stringify(customChecklist));
    } catch {
      // Ignore
    }
  }, [customChecklist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.completedChecklist, JSON.stringify(completedChecklistIds));
    } catch {
      // Ignore
    }
  }, [completedChecklistIds]);

  useEffect(() => {
    try {
      if (selectedDnsId) localStorage.setItem(STORAGE_KEYS.selectedDns, selectedDnsId);
      else localStorage.removeItem(STORAGE_KEYS.selectedDns);
    } catch {
      // Ignore
    }
  }, [selectedDnsId]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const allItems = useMemo(() => [...customItems, ...INITIAL_CATALOG], [customItems]);
  const allChecklist = useMemo(() => [...DEFAULT_CHECKLIST, ...customChecklist], [customChecklist]);

  const selectedItems = useMemo(
    () => allItems.filter((item) => selectedItemIds.includes(item.id)),
    [allItems, selectedItemIds]
  );

  const installedCount = useMemo(
    () => allItems.filter((item) => installedItemIds.includes(item.id)).length,
    [allItems, installedItemIds]
  );

  const selectedTweaks = useMemo(
    () => OPTIMIZATION_TWEAKS.filter((t) => selectedTweakIds.includes(t.id)),
    [selectedTweakIds]
  );

  const selectedDnsPreset = useMemo(
    () => DNS_PRESETS.find((d) => d.id === selectedDnsId) ?? null,
    [selectedDnsId]
  );

  const totalPacketCount =
    selectedItems.length + selectedTweaks.length + (selectedDnsPreset ? 1 : 0);

  function toggleItemSelection(id: string) {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  }

  function toggleItemInstalled(id: string) {
    setInstalledItemIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  }

  function markItemInstalled(id: string) {
    setInstalledItemIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function toggleTweakSelection(id: string) {
    setSelectedTweakIds((prev) =>
      prev.includes(id) ? prev.filter((tweakId) => tweakId !== id) : [...prev, id]
    );
  }

  function handleSelectVisible(ids: string[]) {
    setSelectedItemIds((prev) => Array.from(new Set([...prev, ...ids])));
    notify(`${ids.length} öğe pakete eklendi.`);
  }

  function handleOpenAdd(kind: ItemKind) {
    setEditingItem(null);
    setAddDefaultKind(kind);
    setAddModalOpen(true);
  }

  function handleSaveItem(item: CatalogItem) {
    if (editingItem) {
      setCustomItems((prev) => prev.map((existing) => (existing.id === item.id ? item : existing)));
      notify(`${item.name} güncellendi.`);
    } else {
      setCustomItems((prev) => [item, ...prev]);
      setSelectedItemIds((prev) => (prev.includes(item.id) ? prev : [item.id, ...prev]));
      notify(`${item.name} eklendi ve pakete seçildi.`);
    }
    setEditingItem(null);
  }

  function handleDeleteCustomItem(id: string) {
    const found = customItems.find((i) => i.id === id);
    setCustomItems((prev) => prev.filter((item) => item.id !== id));
    setSelectedItemIds((prev) => prev.filter((itemId) => itemId !== id));
    setInstalledItemIds((prev) => prev.filter((itemId) => itemId !== id));
    if (found) notify(`${found.name} listeden silindi.`);
  }

  function handleApplyPreset(preset: PresetPack) {
    setSelectedItemIds(preset.itemIds);
    setSelectedTweakIds(preset.tweakIds);
    setScriptDrawerOpen(true);
    notify(`${preset.title} profili uygulandı.`);
  }

  function handleSaveProfile(title: string, subtitle: string) {
    const profile: PresetPack = {
      id: `profile-${Date.now()}`,
      title,
      subtitle,
      itemIds: [...selectedItemIds],
      tweakIds: [...selectedTweakIds],
      isCustom: true,
    };
    setCustomProfiles((prev) => [profile, ...prev]);
    notify(`${title} profili kaydedildi.`);
  }

  function handleDeleteProfile(id: string) {
    const found = customProfiles.find((p) => p.id === id);
    setCustomProfiles((prev) => prev.filter((p) => p.id !== id));
    if (found) notify(`${found.title} profili silindi.`);
  }

  function handleImportProfile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const src = parsed.profile || parsed;
        if (!src || typeof src.title !== 'string' || !Array.isArray(src.itemIds)) {
          notify('Geçersiz profil dosyası.');
          return;
        }
        const profile: PresetPack = {
          id: `profile-${Date.now()}`,
          title: src.title.trim() || 'İçe Aktarılan Profil',
          subtitle:
            typeof src.subtitle === 'string' && src.subtitle.trim()
              ? src.subtitle.trim()
              : `${src.itemIds.length} öğe içeren paylaşılan profil.`,
          itemIds: src.itemIds.filter((x: unknown): x is string => typeof x === 'string'),
          tweakIds: Array.isArray(src.tweakIds)
            ? src.tweakIds.filter((x: unknown): x is string => typeof x === 'string')
            : [],
          isCustom: true,
        };
        setCustomProfiles((prev) => [profile, ...prev]);
        notify(`${profile.title} profili içe aktarıldı.`);
      } catch {
        notify('Profil dosyası okunamadı.');
      }
    };
    reader.readAsText(file);
  }

  function handleToggleChecklist(id: string) {
    setCompletedChecklistIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  }

  function handleAddChecklistStep(title: string, group: ChecklistGroup, detail: string) {
    const step: ChecklistItem = {
      id: `chk-custom-${Date.now()}`,
      title,
      group,
      detail,
      isCustom: true,
    };
    setCustomChecklist((prev) => [...prev, step]);
    notify('Yeni kontrol adımı eklendi.');
  }

  function handleDeleteChecklistStep(id: string) {
    setCustomChecklist((prev) => prev.filter((s) => s.id !== id));
    setCompletedChecklistIds((prev) => prev.filter((c) => c !== id));
    notify('Adım silindi.');
  }

  const backupJson = useMemo(
    () =>
      JSON.stringify(
        {
          app: 'Kurulum Pro',
          version: 2,
          exportedAt: new Date().toISOString(),
          customItems,
          selectedItemIds,
          installedItemIds,
          selectedTweakIds,
          customProfiles,
          customChecklist,
          completedChecklistIds,
          selectedDnsId,
        },
        null,
        2
      ),
    [
      customItems,
      selectedItemIds,
      installedItemIds,
      selectedTweakIds,
      customProfiles,
      customChecklist,
      completedChecklistIds,
      selectedDnsId,
    ]
  );

  function handleExportBackup() {
    triggerFileDownload(
      'kurulum-pro-yedek.json',
      backupJson,
      'application/json;charset=utf-8'
    );
    notify('Tüm liste ve profiller yedeklendi.');
  }

  function handleImportBackup(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.customItems)) setCustomItems(parsed.customItems);
        if (Array.isArray(parsed.selectedItemIds)) setSelectedItemIds(parsed.selectedItemIds);
        if (Array.isArray(parsed.installedItemIds)) setInstalledItemIds(parsed.installedItemIds);
        if (Array.isArray(parsed.selectedTweakIds)) setSelectedTweakIds(parsed.selectedTweakIds);
        if (Array.isArray(parsed.customProfiles)) setCustomProfiles(parsed.customProfiles);
        if (Array.isArray(parsed.customChecklist)) setCustomChecklist(parsed.customChecklist);
        if (Array.isArray(parsed.completedChecklistIds)) {
          setCompletedChecklistIds(parsed.completedChecklistIds);
        }
        if (typeof parsed.selectedDnsId === 'string' || parsed.selectedDnsId === null) {
          setSelectedDnsId(parsed.selectedDnsId);
        }
        notify('Yedek başarıyla yüklendi.');
      } catch {
        notify('Geçersiz yedek dosyası.');
      }
    };
    reader.readAsText(file);
  }

  function handleResetDefaults() {
    setCustomItems([]);
    setSelectedItemIds([
      'app-chrome',
      'app-7zip',
      'app-everything',
      'drv-vcredist',
      'drv-dotnet',
    ]);
    setInstalledItemIds([]);
    setSelectedTweakIds(['twk-temp-clean', 'twk-file-ext']);
    setCustomProfiles([]);
    setCustomChecklist([]);
    setCompletedChecklistIds([]);
    setSelectedDnsId(null);
    notify('Varsayılan ayarlara dönüldü.');
  }

  const desktopMode = isDesktopApp();

  return (
    <div className="min-h-screen bg-[#08090c] text-[#f4f6fa] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#0d0f14]/95 hairline-r">
        <div
          className={`px-6 h-16 flex items-center hairline-b ${desktopMode ? 'desktop-drag' : ''}`}
        >
          <button
            type="button"
            onClick={() => setSection('overview')}
            className={`text-[17px] font-semibold tracking-tight text-[#f4f6fa] whitespace-nowrap shrink-0 ${
              desktopMode ? 'desktop-no-drag' : ''
            }`}
          >
            Kurulum Pro
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-5 overflow-y-auto" aria-label="Ana menü">
          {(['Kurulum', 'Sistem'] as const).map((group) => (
            <div key={group} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium text-[#6c7587] tracking-wide">
                {group}
              </p>
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full h-9 px-3 rounded-xl flex items-center gap-3 text-[13px] font-medium transition-colors whitespace-nowrap apple-press ${
                      active
                        ? 'bg-[#1a1f28] text-[#f4f6fa] border border-white/[0.08]'
                        : 'text-[#9ba4b5] hover:text-[#f4f6fa] hover:bg-[#13161d] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#3b82f6]' : 'text-[#6c7587]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                    {item.id === 'updates' && availableAppUpdate?.hasUpdate && (
                      <span className="ml-auto text-[11px] font-mono text-[#60a5fa] shrink-0">
                        v{availableAppUpdate.latestVersion}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 hairline-t space-y-2.5">
          <PWAInstallButton onNotify={notify} />
          <button
            type="button"
            onClick={() => setScriptDrawerOpen(true)}
            className="w-full h-10 px-4 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-sm font-medium inline-flex items-center justify-between whitespace-nowrap apple-press"
          >
            <span className="inline-flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              Kurulum Paketi
            </span>
            <span className="text-xs font-mono tabular-nums bg-black/25 px-2 py-0.5 rounded-md">
              {totalPacketCount}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header
          className={`sticky top-0 z-30 h-14 px-4 lg:px-8 apple-glass hairline-b flex items-center justify-between gap-4 ${
            desktopMode ? 'desktop-drag pr-36 lg:pr-40' : ''
          }`}
        >
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setSection('overview')}
              className={`lg:hidden text-[16px] font-semibold tracking-tight text-[#f4f6fa] whitespace-nowrap shrink-0 ${
                desktopMode ? 'desktop-no-drag' : ''
              }`}
            >
              Kurulum Pro
            </button>
            <p className="hidden lg:block text-sm font-medium text-[#9ba4b5] truncate">
              {NAV_ITEMS.find((i) => i.id === section)?.label}
            </p>
          </div>

          <div className={`flex items-center gap-2 shrink-0 ${desktopMode ? 'desktop-no-drag' : ''}`}>
            <div className="lg:hidden">
              <PWAInstallButton compact onNotify={notify} />
            </div>
            <button
              type="button"
              onClick={() => setScriptDrawerOpen(true)}
              className="h-9 px-3.5 rounded-full bg-[#1a1f28] hover:bg-[#222834] hairline text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 apple-press"
            >
              <Terminal className="w-3.5 h-3.5 text-[#3b82f6]" />
              <span>Paket ({totalPacketCount})</span>
            </button>
          </div>
        </header>

        {/* Mobile Compact Tab Bar */}
        <nav
          aria-label="Mobil menü"
          className="lg:hidden flex items-center gap-1 px-3 py-2 bg-[#0d0f14] hairline-b overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1a1f28] text-[#f4f6fa]'
                    : 'text-[#9ba4b5] hover:text-[#f4f6fa]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-10">
          {section === 'overview' && (
            <OverviewView
              totalItems={allItems.length}
              customCount={customItems.length}
              selectedItemCount={selectedItems.length}
              selectedTweakCount={selectedTweaks.length}
              installedCount={installedCount}
              customProfiles={customProfiles}
              onNavigate={setSection}
              onOpenScript={() => setScriptDrawerOpen(true)}
              onOpenAddModal={() => handleOpenAdd('app')}
              onApplyPreset={handleApplyPreset}
              onSaveProfile={handleSaveProfile}
              onImportProfile={handleImportProfile}
              onDeleteProfile={handleDeleteProfile}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetDefaults={handleResetDefaults}
              onNotify={notify}
            />
          )}

          {section === 'apps' && (
            <CatalogView
              key="apps"
              kind="app"
              items={allItems}
              selectedIds={selectedItemIds}
              installedIds={installedItemIds}
              onToggleSelect={toggleItemSelection}
              onToggleInstalled={toggleItemInstalled}
              onMarkInstalled={markItemInstalled}
              onSelectVisible={handleSelectVisible}
              onAddNew={() => handleOpenAdd('app')}
              onEditItem={(item) => {
                setEditingItem(item);
                setAddDefaultKind(item.kind);
                setAddModalOpen(true);
              }}
              onDeleteItem={handleDeleteCustomItem}
              onNotify={notify}
            />
          )}

          {section === 'drivers' && (
            <CatalogView
              key="drivers"
              kind="driver"
              items={allItems}
              selectedIds={selectedItemIds}
              installedIds={installedItemIds}
              onToggleSelect={toggleItemSelection}
              onToggleInstalled={toggleItemInstalled}
              onMarkInstalled={markItemInstalled}
              onSelectVisible={handleSelectVisible}
              onAddNew={() => handleOpenAdd('driver')}
              onEditItem={(item) => {
                setEditingItem(item);
                setAddDefaultKind(item.kind);
                setAddModalOpen(true);
              }}
              onDeleteItem={handleDeleteCustomItem}
              onNotify={notify}
            />
          )}

          {section === 'system' && <SystemView onNotify={notify} />}

          {section === 'performance' && <PerformanceView onNotify={notify} />}

          {section === 'maintenance' && <MaintenanceView onNotify={notify} />}

          {section === 'diagnostics' && <DiagnosticsView />}

          {section === 'cleaner' && (
            <CleanerView
              selectedTweakIds={selectedTweakIds}
              selectedDnsId={selectedDnsId}
              onToggleTweak={toggleTweakSelection}
              onSelectDns={setSelectedDnsId}
              onNotify={notify}
            />
          )}

          {section === 'updates' && (
            <UpdatesView
              onNotify={notify}
              initialAppUpdate={availableAppUpdate}
              onAppUpdateFound={setAvailableAppUpdate}
            />
          )}

          {section === 'checklist' && (
            <ChecklistView
              items={allChecklist}
              completedIds={completedChecklistIds}
              onToggleComplete={handleToggleChecklist}
              onAddStep={handleAddChecklistStep}
              onDeleteCustomStep={handleDeleteChecklistStep}
              onResetProgress={() => {
                setCompletedChecklistIds([]);
                notify('Kontrol listesi işaretleri sıfırlandı.');
              }}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="px-4 sm:px-6 lg:px-10 py-6 hairline-t text-xs text-[#6c7587] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>Kurulum Pro · Tüm bağlantılar üreticilerin resmi web sitelerine yönlendirir.</span>
          <span>Özel listeniz, profilleriniz ve testleriniz yalnızca cihazınızda çalışır.</span>
        </footer>
      </div>

      {/* Modals & Drawers */}
      <AddItemModal
        open={addModalOpen}
        defaultKind={addDefaultKind}
        editingItem={editingItem}
        onClose={() => {
          setAddModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
      />

      <ScriptDrawer
        open={scriptDrawerOpen}
        selectedItems={selectedItems}
        selectedTweaks={selectedTweaks}
        selectedDnsPreset={selectedDnsPreset}
        backupJson={backupJson}
        onClose={() => setScriptDrawerOpen(false)}
        onRemoveItem={toggleItemSelection}
        onRemoveTweak={toggleTweakSelection}
        onRemoveDns={() => setSelectedDnsId(null)}
        onMarkInstalled={markItemInstalled}
        onClearAll={() => {
          setSelectedItemIds([]);
          setSelectedTweakIds([]);
          setSelectedDnsId(null);
          notify('Paket temizlendi.');
        }}
        onNotify={notify}
      />

      <OfflineBanner />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-[60] px-4 py-2.5 rounded-full bg-[#1a1f28]/95 backdrop-blur-xl hairline text-sm font-medium text-[#f4f6fa] shadow-2xl whitespace-nowrap animate-toast"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
