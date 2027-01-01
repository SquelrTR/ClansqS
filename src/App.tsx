import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  Gamepad2,
  Gauge,
  HardDrive,
  LayoutGrid,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_CHECKLIST,
  DNS_PRESETS,
  INITIAL_CATALOG,
  OPTIMIZATION_TWEAKS,
  PRESET_PACKS,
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
import {
  dispatchGameReaction,
  GAMER_MASCOT_STORAGE_KEY,
  GamerEdgeCompanion,
} from './components/GamerMascot';
import { ScriptDrawer } from './components/ScriptDrawer';
import { SettingsModal } from './components/SettingsModal';
import { SetupWizardModal, type SetupWizardResult } from './components/SetupWizardModal';
import { SystemView } from './components/SystemView';
import {
  AUTO_INSTALL_UPDATE_STORAGE_KEY,
  AUTO_UPDATE_STORAGE_KEY,
  DEFAULT_UPDATE_REPO,
  UPDATE_REPO_STORAGE_KEY,
  UpdatesView,
} from './components/UpdatesView';
import {
  START_SECTION_STORAGE_KEY,
  USAGE_MODE_STORAGE_KEY,
  USAGE_MODES,
  WIZARD_COMPLETED_STORAGE_KEY,
} from './data/modes';
import type {
  AppUpdateInfo,
  CatalogItem,
  ChecklistGroup,
  ChecklistItem,
  ItemKind,
  NavSection,
  PresetPack,
  UpdateProgressPayload,
  UsageMode,
} from './types';
import { getNativeBridge, isDesktopApp } from './utils/native';
import { triggerFileDownload } from './utils/scripts';
import { sanitizeExternalUrl } from './utils/system';

const STORAGE_KEYS = {
  customItems: 'kurulum-pro:custom-items:v1',
  selectedItems: 'kurulum-pro:selected-items:v1',
  installedItems: 'kurulum-pro:installed-items:v1',
  selectedTweaks: 'kurulum-pro:selected-tweaks:v1',
  customProfiles: 'kurulum-pro:custom-profiles:v1',
  customChecklist: 'kurulum-pro:custom-checklist:v1',
  completedChecklist: 'kurulum-pro:completed-checklist:v1',
  selectedDns: 'kurulum-pro:selected-dns:v1',
  sidebarCompact: 'kurulum-pro:sidebar-compact:v1',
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
  { id: 'performance', label: 'Online Oyun & Performans', shortLabel: 'Oyun', group: 'Sistem', icon: Gauge },
  { id: 'cleaner', label: 'Temizlik & Ağ', shortLabel: 'Temizlik', group: 'Sistem', icon: Sparkles },
  { id: 'maintenance', label: 'Bakım & Araçlar', shortLabel: 'Bakım', group: 'Sistem', icon: Wrench },
  { id: 'diagnostics', label: 'Donanım Testleri', shortLabel: 'Test', group: 'Sistem', icon: Activity },
  { id: 'updates', label: 'Güncellemeler', shortLabel: 'Güncelle', group: 'Sistem', icon: RefreshCw },
];

function StudioBrandMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 30 30"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="28"
        height="28"
        rx="9"
        fill="#141416"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="1.2"
      />
      <path
        d="M9.5 8.5V21.5M19.5 8.5L12.5 15L19.5 21.5"
        stroke="#F5F5F7"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20.5" cy="15" r="2.2" fill="#0A84FF" />
    </svg>
  );
}

const OPEN_DRAWER_ONCE_KEY = 'kurulum-pro:open-drawer-once:v1';

export default function App() {
  const isStandaloneWizardView =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'wizard';

  const [usageMode, setUsageMode] = useState<UsageMode>(() => {
    try {
      const saved = localStorage.getItem(USAGE_MODE_STORAGE_KEY);
      if (saved === 'gamer' || saved === 'office' || saved === 'home' || saved === 'pro') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'gamer';
  });
  const [startSection, setStartSection] = useState<NavSection>(() => {
    try {
      const saved = localStorage.getItem(START_SECTION_STORAGE_KEY) as NavSection | null;
      if (saved && NAV_ITEMS.some((i) => i.id === saved)) return saved;
    } catch {
      // ignore
    }
    return 'overview';
  });
  const [section, setSection] = useState<NavSection>(() => {
    try {
      const saved = localStorage.getItem(START_SECTION_STORAGE_KEY) as NavSection | null;
      if (saved && NAV_ITEMS.some((i) => i.id === saved)) return saved;
    } catch {
      // ignore
    }
    return 'overview';
  });
  const [standaloneWizardMode, setStandaloneWizardMode] = useState<boolean>(() => {
    if (isStandaloneWizardView) return true;
    try {
      return !isDesktopApp() && localStorage.getItem(WIZARD_COMPLETED_STORAGE_KEY) !== 'done';
    } catch {
      return false;
    }
  });
  const [wizardOpen, setWizardOpen] = useState<boolean>(() => {
    if (isStandaloneWizardView) return true;
    try {
      return !isDesktopApp() && localStorage.getItem(WIZARD_COMPLETED_STORAGE_KEY) !== 'done';
    } catch {
      return false;
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const [scriptDrawerOpen, setScriptDrawerOpen] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(OPEN_DRAWER_ONCE_KEY) === 'true') {
        localStorage.removeItem(OPEN_DRAWER_ONCE_KEY);
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  });
  const [toast, setToast] = useState<string | null>(null);
  const [availableAppUpdate, setAvailableAppUpdate] = useState<AppUpdateInfo | null>(null);
  const [autoUpdateProgress, setAutoUpdateProgress] = useState<UpdateProgressPayload | null>(null);
  const [autoUpdateDismissed, setAutoUpdateDismissed] = useState(false);
  const [appVersion, setAppVersion] = useState('1.3.0');
  const [sidebarCompact, setSidebarCompact] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.sidebarCompact) === 'true';
    } catch {
      return false;
    }
  });
  const [mascotEnabled, setMascotEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GAMER_MASCOT_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [autoCheckUpdates, setAutoCheckUpdates] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [autoInstallUpdates, setAutoInstallUpdates] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_INSTALL_UPDATE_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [updateRepo, setUpdateRepo] = useState<string>(() => {
    try {
      return localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || DEFAULT_UPDATE_REPO;
    } catch {
      return DEFAULT_UPDATE_REPO;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(GAMER_MASCOT_STORAGE_KEY, String(mascotEnabled));
    } catch {
      // Ignore storage error
    }
  }, [mascotEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(USAGE_MODE_STORAGE_KEY, usageMode);
    } catch {
      // Ignore storage error
    }
  }, [usageMode]);

  useEffect(() => {
    try {
      localStorage.setItem(START_SECTION_STORAGE_KEY, startSection);
    } catch {
      // Ignore storage error
    }
  }, [startSection]);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    let cancelled = false;
    let autoTriggerTimer: number | null = null;
    let autoStarted = false;

    bridge
      .getAppVersion()
      .then((v) => {
        if (!cancelled && v) setAppVersion(v);
      })
      .catch(() => {});

    const unsubProgress = bridge.onUpdateProgress((payload) => {
      if (!cancelled) setAutoUpdateProgress(payload);
    });

    const runCheckAndMaybeAutoInstall = () => {
      try {
        const enabled = localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'false';
        const repo = localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || DEFAULT_UPDATE_REPO;
        if (!enabled || !repo) return;

        bridge
          .checkAppUpdate(repo)
          .then((info) => {
            if (cancelled || !info.ok || !info.hasUpdate) return;
            setAvailableAppUpdate(info);
            setAutoUpdateDismissed(false);
            const autoInstallEnabled =
              localStorage.getItem(AUTO_INSTALL_UPDATE_STORAGE_KEY) !== 'false';
            if (autoInstallEnabled && info.downloadUrl && !autoStarted) {
              setToast(`Yeni sürüm v${info.latestVersion} bulundu · Otomatik güncelleme başlıyor...`);
              autoTriggerTimer = window.setTimeout(() => {
                if (cancelled || autoStarted || !info.downloadUrl) return;
                autoStarted = true;
                bridge
                  .downloadAndInstallUpdate(
                    info.downloadUrl,
                    info.assetName || `Kurulum-Pro-Update-${info.latestVersion}.zip`
                  )
                  .then((res) => {
                    if (!cancelled && !res.ok && res.error) {
                      autoStarted = false;
                      setToast(res.error);
                    }
                  })
                  .catch(() => {
                    autoStarted = false;
                  });
              }, 3500);
            } else {
              setToast(`Yeni sürüm hazır: v${info.latestVersion} · Uygulama içinden güncelleyebilirsiniz`);
            }
          })
          .catch(() => {});
      } catch {
        // Ignore
      }
    };

    runCheckAndMaybeAutoInstall();
    const intervalId = window.setInterval(runCheckAndMaybeAutoInstall, 45 * 60 * 1000);

    return () => {
      cancelled = true;
      if (autoTriggerTimer !== null) window.clearTimeout(autoTriggerTimer);
      window.clearInterval(intervalId);
      unsubProgress();
    };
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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sidebarCompact, String(sidebarCompact));
    } catch {
      // Ignore
    }
  }, [sidebarCompact]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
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

  function handleAddQuickItem(item: CatalogItem) {
    setCustomItems((prev) => {
      const exists = prev.some(
        (existing) =>
          existing.wingetId &&
          item.wingetId &&
          existing.wingetId.toLowerCase() === item.wingetId.toLowerCase()
      );
      if (exists) return prev;
      return [item, ...prev];
    });
    setSelectedItemIds((prev) => (prev.includes(item.id) ? prev : [item.id, ...prev]));
    notify(`${item.name} kataloğa eklendi ve pakete seçildi.`);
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
    dispatchGameReaction(
      preset.title,
      `${preset.title} loadout’u kuşanıldı! Tek tıkla kuruluma hazırsın.`,
      'mina'
    );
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
        if (Array.isArray(parsed.customItems)) {
          const safeItems: CatalogItem[] = [];
          for (const raw of parsed.customItems) {
            if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string') continue;
            const cleanUrl = sanitizeExternalUrl(String(raw.officialUrl || ''));
            if (!cleanUrl) continue;
            const rawWinget = typeof raw.wingetId === 'string' ? raw.wingetId.trim() : '';
            const validWinget =
              rawWinget && /^[A-Za-z0-9._+-]+$/.test(rawWinget) ? rawWinget : undefined;
            safeItems.push({
              id: typeof raw.id === 'string' ? raw.id : `custom-${Date.now()}`,
              name: raw.name.trim().slice(0, 120),
              publisher: typeof raw.publisher === 'string' ? raw.publisher.trim().slice(0, 120) : 'Özel Kaynak',
              kind: raw.kind === 'driver' ? 'driver' : 'app',
              category: raw.category || 'Yardımcı',
              description: typeof raw.description === 'string' ? raw.description.slice(0, 400) : '',
              officialUrl: cleanUrl,
              wingetId: validWinget,
              versionNote: typeof raw.versionNote === 'string' ? raw.versionNote.slice(0, 60) : undefined,
              isCustom: true,
            });
          }
          setCustomItems(safeItems);
        }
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

  function handleSwitchMode(nextMode: UsageMode, applyRecommendedPack = false) {
    const def = USAGE_MODES[nextMode];
    setUsageMode(nextMode);
    setMascotEnabled(def.defaultMascot);
    if (applyRecommendedPack) {
      const preset = PRESET_PACKS.find((p) => p.id === def.presetId);
      if (preset) {
        setSelectedItemIds([...preset.itemIds]);
        setSelectedTweakIds([...preset.tweakIds]);
      }
      if (def.defaultDnsId) {
        setSelectedDnsId(def.defaultDnsId);
      }
    }
    notify(`${def.label} arayüzü etkinleştirildi.`);
    if (def.defaultMascot) {
      dispatchGameReaction(
        def.shortName,
        `${def.label} moduna geçildi! Hazır mısın?`,
        nextMode === 'gamer' ? 'sora' : 'lina'
      );
    }
  }

  async function handleCompleteWizard(result: SetupWizardResult) {
    try {
      localStorage.setItem(USAGE_MODE_STORAGE_KEY, result.mode);
      localStorage.setItem(STORAGE_KEYS.sidebarCompact, String(result.sidebarCompact));
      localStorage.setItem(GAMER_MASCOT_STORAGE_KEY, String(result.mascotEnabled));
      localStorage.setItem(AUTO_INSTALL_UPDATE_STORAGE_KEY, String(result.autoInstallUpdates));
      localStorage.setItem(START_SECTION_STORAGE_KEY, result.startSection);
      if (result.dnsId) localStorage.setItem(STORAGE_KEYS.selectedDns, result.dnsId);
      else localStorage.removeItem(STORAGE_KEYS.selectedDns);
      localStorage.setItem(STORAGE_KEYS.selectedItems, JSON.stringify(result.selectedItemIds));
      localStorage.setItem(STORAGE_KEYS.selectedTweaks, JSON.stringify(result.selectedTweakIds));
      localStorage.setItem(WIZARD_COMPLETED_STORAGE_KEY, 'done');
      if (result.openInstallerDrawer && isStandaloneWizardView) {
        localStorage.setItem(OPEN_DRAWER_ONCE_KEY, 'true');
      }
    } catch {
      // Ignore
    }

    const bridge = getNativeBridge();
    if (isStandaloneWizardView && bridge?.completeWizardAndLaunch) {
      await bridge.completeWizardAndLaunch();
      return;
    }

    setUsageMode(result.mode);
    setSidebarCompact(result.sidebarCompact);
    setMascotEnabled(result.mascotEnabled);
    setAutoInstallUpdates(result.autoInstallUpdates);
    setStartSection(result.startSection);
    setSection(result.startSection);
    setSelectedDnsId(result.dnsId);
    setSelectedItemIds(result.selectedItemIds);
    setSelectedTweakIds(result.selectedTweakIds);
    setWizardOpen(false);
    setStandaloneWizardMode(false);
    if (result.openInstallerDrawer) {
      setScriptDrawerOpen(true);
    }
    const modeDef = USAGE_MODES[result.mode];
    notify(`${modeDef.label} sihirbaz ayarları uygulandı.`);
    if (result.mascotEnabled) {
      dispatchGameReaction(
        modeDef.shortName,
        `${modeDef.label} arayüzü hazır! Kuruluma tek tıkla başlayabiliriz.`,
        result.mode === 'gamer' ? 'mina' : 'lina'
      );
    }
  }

  async function handleDismissWizard() {
    try {
      localStorage.setItem(WIZARD_COMPLETED_STORAGE_KEY, 'done');
    } catch {
      // Ignore
    }
    const bridge = getNativeBridge();
    if (isStandaloneWizardView && bridge?.completeWizardAndLaunch) {
      await bridge.completeWizardAndLaunch();
      return;
    }
    setWizardOpen(false);
    setStandaloneWizardMode(false);
  }

  const desktopMode = isDesktopApp();
  const currentNav = NAV_ITEMS.find((i) => i.id === section);
  const currentModeDef = USAGE_MODES[usageMode];

  if (isStandaloneWizardView || (standaloneWizardMode && wizardOpen)) {
    return (
      <SetupWizardModal
        open
        standalone
        initialMode={usageMode}
        initialSidebarCompact={sidebarCompact}
        initialMascotEnabled={mascotEnabled}
        initialAutoInstall={autoInstallUpdates}
        initialDnsId={selectedDnsId}
        allItems={allItems}
        onPreviewMode={(m) => setUsageMode(m)}
        onComplete={handleCompleteWizard}
        onDismiss={handleDismissWizard}
      />
    );
  }

  return (
    <div
      data-usage-mode={usageMode}
      className="kp-shell min-h-screen text-[#f5f5f7] flex flex-col lg:flex-row"
    >
      {/* Apple macOS / iPadOS Floating Frosted-Glass Navigation Dock */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:my-4 lg:ml-4 kp-mode-dock apple-vibrancy overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          sidebarCompact ? 'lg:w-[88px]' : 'lg:w-[272px]'
        }`}
      >
        <div
          className={`pt-5 pb-4 flex items-center hairline-b ${
            sidebarCompact ? 'px-3 justify-center flex-col gap-3' : 'px-5 justify-between'
          } ${desktopMode ? 'desktop-drag' : ''}`}
        >
          <button
            type="button"
            onClick={() => setSection('overview')}
            title="Ana Sayfaya Dön"
            className={`flex items-center gap-3 text-left whitespace-nowrap shrink-0 apple-press ${
              desktopMode ? 'desktop-no-drag' : ''
            }`}
          >
            <StudioBrandMark />
            {!sidebarCompact && (
              <div className="leading-tight">
                <span className="block text-[15px] font-semibold tracking-tight text-[#f5f5f7]">
                  Kurulum Pro
                </span>
                <span className="block text-[11px] font-mono text-[#636366] tabular-nums">
                  v{appVersion} · {currentModeDef.shortName}
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCompact((v) => !v)}
            title={sidebarCompact ? 'Yan menüyü genişlet' : 'Yan menüyü daralt'}
            aria-label={sidebarCompact ? 'Yan menüyü genişlet' : 'Yan menüyü daralt'}
            className={`w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#98989d] hover:text-white flex items-center justify-center shrink-0 apple-press ${
              desktopMode ? 'desktop-no-drag' : ''
            }`}
          >
            {sidebarCompact ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Ana menü">
          {(['Kurulum', 'Sistem'] as const).map((group) => (
            <div key={group} className="space-y-1.5">
              {!sidebarCompact ? (
                <p className="px-3.5 pb-1 text-[11px] font-medium tracking-wide text-[#636366]">
                  {group}
                </p>
              ) : (
                <div className="mx-3 my-1 hairline-t" aria-hidden="true" />
              )}
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={sidebarCompact ? item.label : undefined}
                    className={`group w-full h-11 rounded-full flex items-center text-[13px] font-medium transition-all duration-200 whitespace-nowrap apple-press ${
                      sidebarCompact ? 'justify-center px-0' : 'gap-3 px-2.5 pr-3.5'
                    } ${
                      active
                        ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                        : 'text-[#a1a1aa] hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-white/[0.06] text-[#a1a1aa] group-hover:bg-white/[0.12] group-hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    {!sidebarCompact && <span className="truncate">{item.label}</span>}
                    {!sidebarCompact && item.id === 'updates' && availableAppUpdate?.hasUpdate && (
                      <span
                        className={`ml-auto text-[11px] font-mono font-semibold shrink-0 tabular-nums ${
                          active ? 'text-white' : 'text-[#409cff]'
                        }`}
                      >
                        v{availableAppUpdate.latestVersion}
                      </span>
                    )}
                    {!sidebarCompact && item.id === 'apps' && selectedItems.length > 0 && (
                      <span
                        className={`ml-auto text-[11px] font-mono tabular-nums ${
                          active ? 'text-white/90' : 'text-[#71717a]'
                        }`}
                      >
                        {selectedItems.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={`hairline-t space-y-2.5 ${sidebarCompact ? 'p-3' : 'p-4'}`}>
          <button
            type="button"
            onClick={() => setMascotEnabled((v) => !v)}
            aria-pressed={mascotEnabled}
            title={
              mascotEnabled
                ? 'Oyuncu Maskotları: Açık (Kapatmak için tıkla)'
                : 'Oyuncu Maskotları: Kapalı (Açmak için tıkla)'
            }
            className={`w-full h-9 rounded-full text-xs font-medium inline-flex items-center whitespace-nowrap transition-colors apple-press ${
              sidebarCompact ? 'justify-center px-0' : 'justify-between px-3.5'
            } ${
              mascotEnabled
                ? 'bg-[#0a84ff]/15 text-[#409cff] hover:bg-[#0a84ff]/25 border border-[#0a84ff]/30'
                : 'bg-white/[0.05] text-[#71717a] hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCompact && <span>Oyuncu Maskotu</span>}
            </span>
            {!sidebarCompact && (
              <span className="font-mono text-[11px]">
                {mascotEnabled ? 'Açık' : 'Kapalı'}
              </span>
            )}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Ayarlar ve Profil Yönetimi"
              className={`h-9 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press ${
                sidebarCompact ? 'col-span-2' : ''
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-[#a1a1aa]" />
              {!sidebarCompact && <span>Ayarlar</span>}
            </button>
            {!sidebarCompact && (
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                title="Kurulum Sihirbazını Aç"
                className="h-9 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-xs font-medium text-[#a1a1aa] hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#409cff]" />
                <span>Sihirbaz</span>
              </button>
            )}
          </div>
          {!sidebarCompact && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-black/45 hairline flex items-center justify-between text-xs">
              <span className="text-[#a1a1aa]">Kurulum özeti</span>
              <span className="font-mono text-white tabular-nums">
                {totalPacketCount} seçili · {installedCount} hazır
              </span>
            </div>
          )}
          {!sidebarCompact && <PWAInstallButton onNotify={notify} />}
          <button
            type="button"
            onClick={() => setScriptDrawerOpen(true)}
            title={sidebarCompact ? `Kurulum Paketi (${totalPacketCount})` : undefined}
            className={`group w-full h-11 rounded-full apple-btn-primary text-white text-sm font-semibold inline-flex items-center whitespace-nowrap apple-press ${
              sidebarCompact ? 'justify-center px-0' : 'justify-between px-4'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Terminal className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
              {!sidebarCompact && <span>Kurulum Paketi</span>}
            </span>
            {!sidebarCompact && (
              <span
                key={totalPacketCount}
                className="text-xs font-mono tabular-nums bg-black/30 px-2.5 py-0.5 rounded-full animate-pop"
              >
                {totalPacketCount}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Apple translucent bar, clean breadcrumb left, oval blue Paket CTA right */}
        <header
          className={`sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-10 apple-glass hairline-b flex items-center justify-between gap-4 ${
            desktopMode ? 'desktop-drag pr-36 lg:pr-44' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSection('overview')}
              className={`lg:hidden flex items-center gap-2.5 whitespace-nowrap shrink-0 apple-press ${
                desktopMode ? 'desktop-no-drag' : ''
              }`}
            >
              <StudioBrandMark />
              <span className="text-[15px] font-semibold tracking-tight text-white">
                Kurulum Pro
              </span>
            </button>
            <div className="hidden lg:flex items-center gap-2 text-xs text-[#71717a] truncate">
              <span>{currentNav?.group}</span>
              <span aria-hidden="true" className="text-white/20">/</span>
              <span className="text-sm font-semibold text-white truncate">
                {currentNav?.label}
              </span>
              <div className="ml-3 pl-3 hairline-l flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="px-2.5 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-[#a1a1aa] hover:text-white inline-flex items-center gap-1.5 apple-press"
                  title="Kullanım Modunu Değiştir"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0a84ff]" />
                  <span>{currentModeDef.label}</span>
                </button>
              </div>
            </div>
          </div>

          <div className={`flex items-center gap-2.5 shrink-0 ${desktopMode ? 'desktop-no-drag' : ''}`}>
            <div className="lg:hidden">
              <PWAInstallButton compact onNotify={notify} />
            </div>
            {availableAppUpdate?.hasUpdate && section !== 'updates' && (
              <button
                type="button"
                onClick={() => setSection('updates')}
                className="h-9 px-3.5 rounded-full bg-[#0a84ff]/15 hover:bg-[#0a84ff]/25 border border-[#0a84ff]/40 text-[#409cff] text-xs font-semibold whitespace-nowrap shrink-0 apple-press"
              >
                Güncelle · v{availableAppUpdate.latestVersion}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Ayarlar"
              title="Ayarlar ve Profil Yönetimi"
              className="h-9 px-4 rounded-full apple-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 apple-press"
            >
              <Settings className="w-3.5 h-3.5 text-[#a1a1aa]" />
              <span className="hidden sm:inline">Ayarlar</span>
            </button>
            <button
              type="button"
              onClick={() => setScriptDrawerOpen(true)}
              className="h-9 px-5 rounded-full apple-btn-primary text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 apple-press shadow-[0_4px_16px_rgba(10,132,255,0.4)]"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                Paket ·{' '}
                <span key={totalPacketCount} className="inline-block animate-pop font-mono">
                  {totalPacketCount}
                </span>
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Floating Pill Tab Bar */}
        <nav
          aria-label="Mobil menü"
          className="lg:hidden flex items-center gap-1.5 px-3 py-2.5 bg-black/90 backdrop-blur-xl hairline-b overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all apple-press ${
                  active
                    ? 'bg-[#0a84ff] text-white shadow-sm'
                    : 'bg-[#1c1c1e] text-[#98989d] hover:text-[#f5f5f7]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-8 lg:py-11">
          {section === 'overview' && (
            <OverviewView
              totalItems={allItems.length}
              customCount={customItems.length}
              selectedItemCount={selectedItems.length}
              selectedTweakCount={selectedTweaks.length}
              installedCount={installedCount}
              usageMode={usageMode}
              mascotEnabled={mascotEnabled}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigate={setSection}
              onOpenScript={() => setScriptDrawerOpen(true)}
              onOpenAddModal={() => handleOpenAdd('app')}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetDefaults={handleResetDefaults}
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
              onAddQuickItem={handleAddQuickItem}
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
              onAddQuickItem={handleAddQuickItem}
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

          {section === 'diagnostics' && (
            <DiagnosticsView
              customItems={customItems}
              allItems={allItems}
              mascotEnabled={mascotEnabled}
            />
          )}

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
        <footer className="px-4 sm:px-6 lg:px-10 py-5 hairline-t text-xs text-[#636366] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>Kurulum Pro · Resmi kaynaklı kurulum ve yerel Windows yönetimi.</span>
          <span>Tüm verileriniz ve profilleriniz yalnızca cihazınızda tutulur.</span>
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

      <SettingsModal
        open={settingsOpen}
        usageMode={usageMode}
        sidebarCompact={sidebarCompact}
        mascotEnabled={mascotEnabled}
        autoCheckUpdates={autoCheckUpdates}
        autoInstallUpdates={autoInstallUpdates}
        updateRepo={updateRepo}
        startSection={startSection}
        customProfiles={customProfiles}
        selectedItemCount={selectedItems.length}
        selectedTweakCount={selectedTweaks.length}
        onClose={() => setSettingsOpen(false)}
        onChangeMode={(m, applyPack) => handleSwitchMode(m, applyPack)}
        onToggleSidebarCompact={(next) => setSidebarCompact(next)}
        onToggleMascot={(next) => setMascotEnabled(next)}
        onChangeAutoCheckUpdates={(next) => {
          setAutoCheckUpdates(next);
          try {
            localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, String(next));
          } catch {
            // ignore
          }
        }}
        onChangeAutoInstallUpdates={(next) => {
          setAutoInstallUpdates(next);
          try {
            localStorage.setItem(AUTO_INSTALL_UPDATE_STORAGE_KEY, String(next));
          } catch {
            // ignore
          }
        }}
        onChangeUpdateRepo={(repo) => {
          const clean = repo || DEFAULT_UPDATE_REPO;
          setUpdateRepo(clean);
          try {
            localStorage.setItem(UPDATE_REPO_STORAGE_KEY, clean);
          } catch {
            // ignore
          }
          notify('Güncelleme deposu kaydedildi.');
        }}
        onChangeStartSection={(sec) => {
          setStartSection(sec);
          notify('Açılış sayfası güncellendi.');
        }}
        onApplyPreset={handleApplyPreset}
        onSaveProfile={handleSaveProfile}
        onImportProfile={handleImportProfile}
        onDeleteProfile={handleDeleteProfile}
        onOpenWizard={() => setWizardOpen(true)}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetDefaults={handleResetDefaults}
        onNotify={notify}
      />

      <SetupWizardModal
        open={wizardOpen}
        initialMode={usageMode}
        initialSidebarCompact={sidebarCompact}
        initialMascotEnabled={mascotEnabled}
        initialAutoInstall={autoInstallUpdates}
        initialDnsId={selectedDnsId}
        allItems={allItems}
        onPreviewMode={(m) => setUsageMode(m)}
        onComplete={handleCompleteWizard}
        onDismiss={handleDismissWizard}
      />

      <GamerEdgeCompanion
        section={section}
        enabled={mascotEnabled}
        sidebarCompact={sidebarCompact}
        avoidBottomRightHud={Boolean(
          autoUpdateProgress && autoUpdateProgress.stage !== 'error' && !autoUpdateDismissed
        )}
        onToggleEnabled={(next) => {
          setMascotEnabled(next);
          if (!next) {
            notify('Oyuncu maskotları gizlendi. Sol menüden dilediğiniz zaman açabilirsiniz.');
          }
        }}
      />

      {/* Live Auto-Update Floating HUD */}
      {autoUpdateProgress &&
        autoUpdateProgress.stage !== 'error' &&
        !autoUpdateDismissed && (
          <div className="fixed bottom-6 right-5 z-[62] w-[calc(100vw-2.5rem)] sm:w-80 p-4 rounded-[22px] apple-vibrancy shadow-2xl space-y-2 animate-modal-enter">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#f5f5f7] truncate">
                {autoUpdateProgress.stage === 'downloading'
                  ? `Güncelleme indiriliyor${availableAppUpdate?.latestVersion ? ` · v${availableAppUpdate.latestVersion}` : ''}`
                  : autoUpdateProgress.stage === 'verifying'
                    ? 'Paket doğrulanıyor...'
                    : 'Uygulanıyor ve yenileniyor...'}
              </span>
              <span className="font-mono text-[#409cff] tabular-nums shrink-0">
                %{autoUpdateProgress.percent}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="relative h-full rounded-full bg-[#0a84ff] transition-[width] duration-200 overflow-hidden"
                style={{ width: `${autoUpdateProgress.percent}%` }}
              >
                <span className="kp-bar-shimmer" aria-hidden="true" />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAutoUpdateDismissed(true)}
                className="text-[11px] text-[#636366] hover:text-[#f5f5f7]"
              >
                Gizle
              </button>
            </div>
          </div>
        )}

      {/* Apple-style Floating Pill Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] truncate sm:whitespace-nowrap px-5 py-2.5 rounded-full bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/[0.12] text-sm font-medium text-[#f5f5f7] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.9)] animate-toast"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
