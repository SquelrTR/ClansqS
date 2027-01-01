import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Code2,
  Gamepad2,
  Home,
  Sliders,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { DNS_PRESETS, PRESET_PACKS } from '../data/catalog';
import { USAGE_MODE_LIST, USAGE_MODES } from '../data/modes';
import type { CatalogItem, NavSection, UsageMode } from '../types';
import { isDesktopApp } from '../utils/native';

export interface SetupWizardResult {
  mode: UsageMode;
  sidebarCompact: boolean;
  mascotEnabled: boolean;
  autoInstallUpdates: boolean;
  startSection: NavSection;
  dnsId: string | null;
  selectedItemIds: string[];
  selectedTweakIds: string[];
  openInstallerDrawer: boolean;
}

interface SetupWizardModalProps {
  open: boolean;
  standalone?: boolean;
  initialMode: UsageMode;
  initialSidebarCompact: boolean;
  initialMascotEnabled: boolean;
  initialAutoInstall: boolean;
  initialDnsId: string | null;
  allItems: CatalogItem[];
  onPreviewMode: (mode: UsageMode) => void;
  onComplete: (result: SetupWizardResult) => void;
  onDismiss: () => void;
}

function ModeIcon({ mode, className }: { mode: UsageMode; className?: string }) {
  if (mode === 'gamer') return <Gamepad2 className={className} />;
  if (mode === 'office') return <Briefcase className={className} />;
  if (mode === 'home') return <Home className={className} />;
  return <Code2 className={className} />;
}

export function SetupWizardModal({
  open,
  standalone = false,
  initialMode,
  initialSidebarCompact,
  initialMascotEnabled,
  initialAutoInstall,
  initialDnsId,
  allItems,
  onPreviewMode,
  onComplete,
  onDismiss,
}: SetupWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [mode, setMode] = useState<UsageMode>(initialMode);
  const [sidebarCompact, setSidebarCompact] = useState(initialSidebarCompact);
  const [mascotEnabled, setMascotEnabled] = useState(initialMascotEnabled);
  const [autoInstallUpdates, setAutoInstallUpdates] = useState(initialAutoInstall);
  const [startSection, setStartSection] = useState<NavSection>('overview');
  const [dnsId, setDnsId] = useState<string | null>(initialDnsId);
  const [pickedItemIds, setPickedItemIds] = useState<string[]>([]);
  const [pickedTweakIds, setPickedTweakIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setMode(initialMode);
    const def = USAGE_MODES[initialMode];
    const preset = PRESET_PACKS.find((p) => p.id === def.presetId) || PRESET_PACKS[0];
    setPickedItemIds([...preset.itemIds]);
    setPickedTweakIds([...preset.tweakIds]);
    setMascotEnabled(def.defaultMascot);
    setDnsId(initialDnsId ?? def.defaultDnsId);
    setStartSection(def.defaultStartSection);
  }, [open, initialMode, initialDnsId]);

  useEffect(() => {
    if (!open || standalone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, standalone, onDismiss]);

  if (!open) return null;

  const desktopMode = isDesktopApp();
  const activeDef = USAGE_MODES[mode];
  const preset = PRESET_PACKS.find((p) => p.id === activeDef.presetId) || PRESET_PACKS[0];

  function handleSelectMode(nextMode: UsageMode) {
    setMode(nextMode);
    onPreviewMode(nextMode);
    const nextDef = USAGE_MODES[nextMode];
    const nextPreset = PRESET_PACKS.find((p) => p.id === nextDef.presetId) || PRESET_PACKS[0];
    setPickedItemIds([...nextPreset.itemIds]);
    setPickedTweakIds([...nextPreset.tweakIds]);
    setMascotEnabled(nextDef.defaultMascot);
    setDnsId(nextDef.defaultDnsId);
    setStartSection(nextDef.defaultStartSection);
  }

  function togglePickedItem(id: string) {
    setPickedItemIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  const candidateIds = Array.from(
    new Set([
      ...preset.itemIds,
      ...(mode === 'gamer'
        ? [
            'app-discord',
            'app-riot',
            'app-steam',
            'app-epic',
            'app-battlenet',
            'app-process-lasso',
            'app-exitlag',
            'drv-vcredist',
            'drv-directx',
          ]
        : mode === 'office'
          ? [
              'app-ms365',
              'app-acrobat',
              'app-teams',
              'app-zoom',
              'app-slack',
              'app-winrar',
              'app-1password',
              'app-libreoffice',
            ]
          : mode === 'home'
            ? [
                'app-chrome',
                'app-vlc',
                'app-spotify',
                'app-winrar',
                'app-telegram',
                'app-malwarebytes',
                'app-sumatra',
              ]
            : [
                'app-vscode',
                'app-jetbrains',
                'app-docker',
                'app-git',
                'app-adobe-cc',
                'app-figma',
                'app-terminal',
              ]),
    ])
  );

  const candidateItems = candidateIds
    .map((id) => allItems.find((i) => i.id === id))
    .filter((i): i is CatalogItem => Boolean(i));

  function finish(openDrawer: boolean) {
    onComplete({
      mode,
      sidebarCompact,
      mascotEnabled,
      autoInstallUpdates,
      startSection,
      dnsId,
      selectedItemIds: pickedItemIds,
      selectedTweakIds: pickedTweakIds,
      openInstallerDrawer: openDrawer,
    });
  }

  const wizardPanel = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
      className={
        standalone && desktopMode
          ? 'w-full h-screen flex flex-col bg-[#08090c] text-[#f5f5f7] overflow-hidden'
          : 'relative z-10 w-full max-w-[760px] max-h-[88vh] flex flex-col rounded-[26px] apple-vibrancy shadow-[0_32px_90px_-20px_rgba(0,0,0,0.95)] overflow-hidden animate-modal-enter'
      }
    >
      {/* Top Progress Header */}
      <div
        className={`px-6 py-4 hairline-b flex items-center justify-between gap-4 ${
          standalone && desktopMode ? 'desktop-drag pr-36' : ''
        }`}
      >
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-medium kp-mode-accent-text">
            Kurulum Sihirbazı · Adım {step} / 4
          </p>
          <h2 id="wizard-title" className="text-lg sm:text-xl font-semibold text-[#f5f5f7] truncate">
            {step === 1
              ? 'Bilgisayarınızı ne amaçla kullanıyorsunuz?'
              : step === 2
                ? 'Arayüz ve deneyimi özelleştirin'
                : step === 3
                  ? 'Önerilen uygulamaları seçin'
                  : 'Özeti onaylayın ve uygulamayı açın'}
          </h2>
        </div>

        {!(standalone && desktopMode) && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Sihirbazı şimdi geç"
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#98989d] hover:text-white flex items-center justify-center shrink-0 apple-press"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Stepper Bar */}
      <div className="h-1 w-full bg-white/[0.06] shrink-0">
        <div
          className="h-full kp-mode-cta transition-[width] duration-300"
          style={{ width: `${(step / 4) * 100}%` }}
        />
      </div>

      {/* Step Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <p className="text-xs sm:text-sm text-[#98989d]">
              Seçeceğiniz profile göre Kurulum Pro’nun arayüz düzeni, renk teması, menü yerleşimi ve başlangıç paketi tamamen size özel hazırlanır.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {USAGE_MODE_LIST.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectMode(item.id)}
                    className={`text-left p-4 rounded-[20px] transition-all apple-press space-y-2.5 ${
                      active ? 'kp-panel-active' : 'kp-panel kp-surface-hover'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${item.accentHex}22`,
                            color: item.accentHex,
                          }}
                        >
                          <ModeIcon mode={item.id} className="w-4 h-4" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#f5f5f7]">{item.label}</p>
                          <p className="text-[11px] text-[#98989d]">{item.tagline}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          active ? 'kp-mode-cta text-white' : 'bg-white/[0.06] text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#98989d]">{item.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-[18px] kp-panel space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#f5f5f7]">
                  <Sliders className="w-4 h-4 kp-mode-accent-text" />
                  Yan Menü Görünümü
                </div>
                <p className="text-xs text-[#98989d]">
                  Geniş menü açıklayıcı metin gösterir; kompakt mod içerik alanını büyütür.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSidebarCompact(false)}
                    className={`h-9 rounded-full text-xs font-medium apple-press ${
                      !sidebarCompact
                        ? 'kp-mode-cta text-white'
                        : 'bg-[#1c1c1e] text-[#98989d] hover:text-white'
                    }`}
                  >
                    Geniş Menü
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarCompact(true)}
                    className={`h-9 rounded-full text-xs font-medium apple-press ${
                      sidebarCompact
                        ? 'kp-mode-cta text-white'
                        : 'bg-[#1c1c1e] text-[#98989d] hover:text-white'
                    }`}
                  >
                    Kompakt
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-[18px] kp-panel space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#f5f5f7]">
                    Oyuncu Anime Maskotları
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={mascotEnabled}
                    onClick={() => setMascotEnabled((v) => !v)}
                    className="kp-switch"
                  >
                    <span className="kp-switch-thumb" />
                  </button>
                </div>
                <p className="text-xs text-[#98989d] leading-relaxed">
                  Kenardan beliren tatlı karakterleri ve sayfalara özel anlık oyun göndermelerini açar veya kapatır.
                </p>
              </div>

              <div className="p-4 rounded-[18px] kp-panel space-y-2.5">
                <label
                  htmlFor="wizard-start-section"
                  className="block text-sm font-semibold text-[#f5f5f7]"
                >
                  Açılış Ekranı
                </label>
                <select
                  id="wizard-start-section"
                  value={startSection}
                  onChange={(e) => setStartSection(e.target.value as NavSection)}
                  className="w-full h-9 pl-3.5 rounded-full kp-subrow kp-select text-xs font-medium text-[#f5f5f7]"
                >
                  <option value="overview" className="bg-[#141416]">
                    Genel Bakış ({activeDef.shortName} Tasarımı)
                  </option>
                  <option value="apps" className="bg-[#141416]">
                    Uygulamalar Kataloğu
                  </option>
                  <option value="drivers" className="bg-[#141416]">
                    Sürücüler & Çalışma Zamanları
                  </option>
                  <option value="performance" className="bg-[#141416]">
                    Oyun & Performans Merkezi
                  </option>
                  <option value="system" className="bg-[#141416]">
                    Sistem Özellikleri
                  </option>
                </select>
              </div>

              <div className="p-4 rounded-[18px] kp-panel space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#f5f5f7]">
                    Otomatik Güncelleme
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoInstallUpdates}
                    onClick={() => setAutoInstallUpdates((v) => !v)}
                    className="kp-switch"
                  >
                    <span className="kp-switch-thumb" />
                  </button>
                </div>
                <p className="text-xs text-[#98989d] leading-relaxed">
                  Yeni Kurulum Pro sürümü çıktığında exe indirmeden kendi içinde günceller.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-[18px] kp-panel space-y-2.5">
              <p className="text-sm font-semibold text-[#f5f5f7]">Varsayılan DNS Profili</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDnsId(null)}
                  className={`h-8 px-3.5 rounded-full text-xs font-medium apple-press ${
                    dnsId === null
                      ? 'kp-mode-cta text-white'
                      : 'bg-[#1c1c1e] text-[#98989d] hover:text-white'
                  }`}
                >
                  Mevcut DNS
                </button>
                {DNS_PRESETS.filter((d) => d.id !== 'dns-auto').map((dns) => (
                  <button
                    key={dns.id}
                    type="button"
                    onClick={() => setDnsId(dns.id)}
                    className={`h-8 px-3.5 rounded-full text-xs font-medium apple-press ${
                      dnsId === dns.id
                        ? 'kp-mode-cta text-white'
                        : 'bg-[#1c1c1e] text-[#98989d] hover:text-white'
                    }`}
                  >
                    {dns.name} ({dns.primary})
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm text-[#98989d]">
                <span className="text-[#f5f5f7] font-medium">{activeDef.label}</span> için önerilen yazılımlar ({pickedItemIds.length} seçili):
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPickedItemIds(candidateItems.map((c) => c.id))}
                  className="text-xs font-medium kp-mode-accent-text hover:underline"
                >
                  Tümünü Seç
                </button>
                <span className="text-[#636366]">·</span>
                <button
                  type="button"
                  onClick={() => setPickedItemIds([])}
                  className="text-xs font-medium text-[#98989d] hover:text-[#f5f5f7]"
                >
                  Temizle
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {candidateItems.map((item) => {
                const selected = pickedItemIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => togglePickedItem(item.id)}
                    className={`p-3 rounded-2xl text-left flex items-start justify-between gap-2.5 transition-all apple-press ${
                      selected ? 'kp-panel-active' : 'kp-panel hover:border-white/20'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[#f5f5f7] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#98989d] truncate">
                        {item.category} · {item.publisher}
                        {item.licenseType === 'Lisanslı / Ticari' ? ' · Lisanslı' : ''}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        selected ? 'kp-mode-cta text-white' : 'bg-white/[0.06] text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="p-5 rounded-[20px] kp-panel grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-xs text-[#98989d]">Seçili Arayüz Profili</p>
                <p className="text-base font-semibold text-[#f5f5f7]">{activeDef.label}</p>
                <p className="text-xs text-[#636366]">{activeDef.tagline}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-[#98989d]">Kurulum Paketi İçeriği</p>
                <p className="text-base font-semibold text-[#f5f5f7] tabular-nums">
                  {pickedItemIds.length} uygulama · {pickedTweakIds.length} sistem ayarı
                </p>
                <p className="text-xs text-[#636366]">
                  {dnsId
                    ? `DNS: ${DNS_PRESETS.find((d) => d.id === dnsId)?.name || 'Özel'}`
                    : 'DNS ayarı mevcut bırakılacak'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-[#98989d]">Arayüz & Maskot</p>
                <p className="text-xs font-medium text-[#f5f5f7]">
                  {sidebarCompact ? 'Kompakt Menü' : 'Geniş Menü'} ·{' '}
                  {mascotEnabled ? 'Oyuncu Maskotu Açık' : 'Maskot Gizli'}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-[#98989d]">Otomatik Güncelleme</p>
                <p className="text-xs font-medium text-[#f5f5f7]">
                  {autoInstallUpdates ? 'Otomatik indir & uygula açık' : 'Yalnızca bildirim ver'}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#98989d]">
              Tamamlandıktan sonra uygulama doğrudan{' '}
              <span className="text-[#f5f5f7] font-medium">{activeDef.label}</span> arayüzüyle açılacak. İstediğiniz zaman <span className="text-[#f5f5f7] font-medium">Ayarlar</span> üzerinden profilinizi değiştirebilirsiniz.
            </p>
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="px-6 py-4 hairline-t bg-black/55 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3 | 4) : onDismiss())}
          className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
        >
          {step > 1 ? (
            <>
              <ArrowLeft className="w-3.5 h-3.5" />
              Geri
            </>
          ) : (
            'Varsayılan ile Başla'
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
              className="h-9 px-5 rounded-full kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              Devam Et
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => finish(false)}
                className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-semibold text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
              >
                <Sparkles className="w-3.5 h-3.5 kp-mode-accent-text" />
                Uygula ve Uygulamayı Aç
              </button>
              <button
                type="button"
                onClick={() => finish(true)}
                className="h-9 px-5 rounded-full kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
              >
                <Terminal className="w-3.5 h-3.5" />
                Uygula ve Paketi Kur
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (standalone) {
    if (desktopMode) {
      return (
        <div data-usage-mode={mode} className="kp-shell min-h-screen">
          {wizardPanel}
        </div>
      );
    }
    return (
      <div
        data-usage-mode={mode}
        className="kp-shell min-h-screen text-[#f5f5f7] flex items-center justify-center p-4 sm:p-6"
      >
        {wizardPanel}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-xl animate-backdrop-fade"
        onClick={onDismiss}
        aria-hidden="true"
      />
      {wizardPanel}
    </div>
  );
}
