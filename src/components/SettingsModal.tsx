import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Briefcase,
  Check,
  Code2,
  Download,
  Gamepad2,
  Home,
  RotateCcw,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PRESET_PACKS } from '../data/catalog';
import { USAGE_MODE_LIST } from '../data/modes';
import type { NavSection, PresetPack, UsageMode } from '../types';
import { triggerFileDownload } from '../utils/scripts';

interface SettingsModalProps {
  open: boolean;
  usageMode: UsageMode;
  sidebarCompact: boolean;
  mascotEnabled: boolean;
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
  updateRepo: string;
  startSection: NavSection;
  customProfiles: PresetPack[];
  selectedItemCount: number;
  selectedTweakCount: number;
  onClose: () => void;
  onChangeMode: (mode: UsageMode, applyRecommendedPack: boolean) => void;
  onToggleSidebarCompact: (next: boolean) => void;
  onToggleMascot: (next: boolean) => void;
  onChangeAutoCheckUpdates: (next: boolean) => void;
  onChangeAutoInstallUpdates: (next: boolean) => void;
  onChangeUpdateRepo: (repo: string) => void;
  onChangeStartSection: (section: NavSection) => void;
  onApplyPreset: (preset: PresetPack) => void;
  onSaveProfile: (title: string, subtitle: string) => void;
  onImportProfile: (file: File) => void;
  onDeleteProfile: (id: string) => void;
  onOpenWizard: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

function ModeBadgeIcon({ mode, className }: { mode: UsageMode; className?: string }) {
  if (mode === 'gamer') return <Gamepad2 className={className} />;
  if (mode === 'office') return <Briefcase className={className} />;
  if (mode === 'home') return <Home className={className} />;
  return <Code2 className={className} />;
}

export function SettingsModal({
  open,
  usageMode,
  sidebarCompact,
  mascotEnabled,
  autoCheckUpdates,
  autoInstallUpdates,
  updateRepo,
  startSection,
  customProfiles,
  selectedItemCount,
  selectedTweakCount,
  onClose,
  onChangeMode,
  onToggleSidebarCompact,
  onToggleMascot,
  onChangeAutoCheckUpdates,
  onChangeAutoInstallUpdates,
  onChangeUpdateRepo,
  onChangeStartSection,
  onApplyPreset,
  onSaveProfile,
  onImportProfile,
  onDeleteProfile,
  onOpenWizard,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
  onNotify,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'profile' | 'scenarios' | 'updates' | 'data'>('profile');
  const [applyPackOnSwitch, setApplyPackOnSwitch] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [repoDraft, setRepoDraft] = useState(updateRepo);
  const [showNewProfile, setShowNewProfile] = useState(false);
  const [profileTitle, setProfileTitle] = useState('');
  const [profileSubtitle, setProfileSubtitle] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRepoDraft(updateRepo);
  }, [updateRepo, open]);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      setShowNewProfile(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const allProfiles = [...customProfiles, ...PRESET_PACKS];
  const totalSelected = selectedItemCount + selectedTweakCount;

  function handleSaveNewProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profileTitle.trim()) return;
    onSaveProfile(
      profileTitle.trim(),
      profileSubtitle.trim() ||
        `${selectedItemCount} uygulama/sürücü ve ${selectedTweakCount} ayar içeren özel profil.`
    );
    setProfileTitle('');
    setProfileSubtitle('');
    setShowNewProfile(false);
  }

  function handleExportSingleProfile(preset: PresetPack) {
    const payload = JSON.stringify(
      {
        type: 'kurulum-pro-profile',
        version: 1,
        exportedAt: new Date().toISOString(),
        profile: {
          title: preset.title,
          subtitle: preset.subtitle,
          itemIds: preset.itemIds,
          tweakIds: preset.tweakIds,
        },
      },
      null,
      2
    );
    const slug = preset.title
      .toLowerCase()
      .replace(/[^a-z0-9ğüşöçı]+/gi, '-')
      .replace(/^-|-$/g, '');
    triggerFileDownload(
      `profil-${slug || 'ozel'}.json`,
      payload,
      'application/json;charset=utf-8'
    );
    onNotify(`${preset.title} profili JSON olarak dışa aktarıldı.`);
  }

  return (
    <div className="fixed inset-0 z-[72] flex items-center justify-center p-4 sm:p-6">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xl animate-backdrop-fade"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="relative z-10 w-full max-w-3xl max-h-[88vh] flex flex-col rounded-[26px] apple-vibrancy shadow-[0_30px_80px_-20px_rgba(0,0,0,0.95)] overflow-hidden animate-modal-enter"
      >
        {/* Header */}
        <div className="px-6 py-5 hairline-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-2xl bg-[#0a84ff]/15 kp-mode-accent-text flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </span>
            <div>
              <h2 id="settings-modal-title" className="text-lg font-semibold text-[#f5f5f7]">
                Ayarlar ve Profil Yönetimi
              </h2>
              <p className="text-xs text-[#98989d]">
                Arayüz modunu, hazır kurulum profillerini ve otomatik güncelleme tercihlerini yönetin.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Ayarları kapat"
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#98989d] hover:text-white flex items-center justify-center shrink-0 apple-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subtabs */}
        <div className="px-6 py-3 hairline-b bg-black/30 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'profile' as const, label: 'Mod & Arayüz' },
            { id: 'scenarios' as const, label: `Kayıtlı Profiller (${allProfiles.length})` },
            { id: 'updates' as const, label: 'Otomatik Güncelleme' },
            { id: 'data' as const, label: 'Sihirbaz & Yedek' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
                tab === t.id
                  ? 'kp-mode-cta text-white'
                  : 'bg-[#1c1c1e] text-[#98989d] hover:text-[#f5f5f7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'profile' && (
            <>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#f5f5f7]">
                    Kullanım Modu (Özel Arayüz Tasarımı)
                  </h3>
                  <label className="inline-flex items-center gap-2 text-xs text-[#98989d] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyPackOnSwitch}
                      onChange={(e) => setApplyPackOnSwitch(e.target.checked)}
                      className="rounded border-white/20 bg-[#141416] text-[#0a84ff]"
                    />
                    Mod değişince önerilen uygulama paketini de yükle
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {USAGE_MODE_LIST.map((m) => {
                    const active = usageMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeMode(m.id, applyPackOnSwitch)}
                        className={`p-4 rounded-2xl text-left transition-all apple-press space-y-2 ${
                          active ? 'kp-panel-active' : 'kp-panel hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: `${m.accentHex}22`,
                                color: m.accentHex,
                              }}
                            >
                              <ModeBadgeIcon mode={m.id} className="w-4 h-4" />
                            </span>
                            <span className="text-sm font-semibold text-[#f5f5f7]">{m.label}</span>
                          </div>
                          {active && <Check className="w-4 h-4 kp-mode-accent-text shrink-0" />}
                        </div>
                        <p className="text-xs text-[#98989d] leading-snug">{m.tagline}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 pt-4 hairline-t">
                <h3 className="text-sm font-semibold text-[#f5f5f7]">Görünüm ve Davranış</h3>

                <div className="divide-y divide-white/[0.06] rounded-2xl kp-panel overflow-hidden">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#f5f5f7]">Kompakt Yan Menü</p>
                      <p className="text-xs text-[#98989d]">
                        Kenar çubuğunu yalnızca simgelere daraltarak çalışma alanını genişletir.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sidebarCompact}
                      onClick={() => onToggleSidebarCompact(!sidebarCompact)}
                      className="kp-switch"
                    >
                      <span className="kp-switch-thumb" />
                    </button>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#f5f5f7]">Oyuncu Anime Maskotları</p>
                      <p className="text-xs text-[#98989d]">
                        Kenardan beliren tatlı karakterleri ve sayfalara özel anlık oyun göndermelerini gösterir.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={mascotEnabled}
                      onClick={() => onToggleMascot(!mascotEnabled)}
                      className="kp-switch"
                    >
                      <span className="kp-switch-thumb" />
                    </button>
                  </div>

                  <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[#f5f5f7]">Başlangıç Sayfası</p>
                      <p className="text-xs text-[#98989d]">
                        Uygulama açıldığında ilk görüntülenecek sekme.
                      </p>
                    </div>
                    <select
                      aria-label="Başlangıç sayfası"
                      value={startSection}
                      onChange={(e) => onChangeStartSection(e.target.value as NavSection)}
                      className="h-9 pl-3.5 rounded-full kp-subrow kp-select text-xs font-medium text-[#f5f5f7]"
                    >
                      <option value="overview" className="bg-[#141416]">
                        Genel Bakış
                      </option>
                      <option value="apps" className="bg-[#141416]">
                        Uygulamalar
                      </option>
                      <option value="drivers" className="bg-[#141416]">
                        Sürücüler
                      </option>
                      <option value="performance" className="bg-[#141416]">
                        Oyun & Performans
                      </option>
                      <option value="system" className="bg-[#141416]">
                        Sistem Özellikleri
                      </option>
                      <option value="diagnostics" className="bg-[#141416]">
                        Donanım Testleri
                      </option>
                    </select>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'scenarios' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-xs text-[#98989d]">
                  Hazır kurulum senaryolarını tek dokunuşla uygulayın veya mevcut listenizi profil olarak saklayın.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => profileInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#98989d]" />
                    Profil İçe Aktar
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewProfile((v) => !v)}
                    className="h-9 px-4 rounded-full kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Mevcut Seçimi Kaydet
                  </button>
                  <input
                    ref={profileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportProfile(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {showNewProfile && (
                <form
                  onSubmit={handleSaveNewProfile}
                  className="p-4 rounded-2xl kp-panel flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={profileTitle}
                    onChange={(e) => setProfileTitle(e.target.value)}
                    placeholder="Profil adı (Örn: İş Laptopu)"
                    autoFocus
                    className="flex-1 h-10 px-4 rounded-full bg-black hairline text-xs text-[#f5f5f7] placeholder:text-[#636366] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={profileSubtitle}
                    onChange={(e) => setProfileSubtitle(e.target.value)}
                    placeholder="Kısa açıklama"
                    className="flex-[1.3] h-10 px-4 rounded-full bg-black hairline text-xs text-[#f5f5f7] placeholder:text-[#636366] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={totalSelected === 0}
                    className="h-10 px-5 rounded-full kp-mode-cta disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap apple-press"
                  >
                    Kaydet
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allProfiles.map((preset) => (
                  <div
                    key={preset.id}
                    className="p-4 rounded-2xl kp-panel flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#636366] tabular-nums">
                          {preset.isCustom ? 'Size Özel' : 'Hazır Paket'} · {preset.itemIds.length}{' '}
                          öğe · {preset.tweakIds.length} ayar
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleExportSingleProfile(preset)}
                            aria-label={`${preset.title} dışa aktar`}
                            className="p-1.5 rounded-full text-[#636366] hover:text-white hover:bg-white/[0.08]"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          {preset.isCustom && (
                            <button
                              type="button"
                              onClick={() => onDeleteProfile(preset.id)}
                              aria-label={`${preset.title} sil`}
                              className="p-1.5 rounded-full text-[#636366] hover:text-[#ff453a] hover:bg-white/[0.08]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <h4 className="text-sm font-semibold text-[#f5f5f7]">{preset.title}</h4>
                      <p className="text-xs text-[#98989d] leading-snug">{preset.subtitle}</p>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPreset(preset);
                          onClose();
                        }}
                        className="h-8 px-4 rounded-full kp-mode-cta text-white text-xs font-semibold apple-press"
                      >
                        Paketi Uygula
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'updates' && (
            <div className="space-y-4">
              <div className="divide-y divide-white/[0.06] rounded-2xl kp-panel overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#f5f5f7]">
                      Açılışta Otomatik Sürüm Denetimi
                    </p>
                    <p className="text-xs text-[#98989d]">
                      Başlangıçta ve 45 dakikada bir GitHub Releases üzerinden yeni sürümü kontrol eder.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoCheckUpdates}
                    onClick={() => onChangeAutoCheckUpdates(!autoCheckUpdates)}
                    className="kp-switch"
                  >
                    <span className="kp-switch-thumb" />
                  </button>
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#f5f5f7]">Otomatik İndir ve Uygula</p>
                    <p className="text-xs text-[#98989d]">
                      Yeni sürüm bulunduğunda tekrar exe indirmenize gerek kalmadan uygulamayı yerinde günceller.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoInstallUpdates}
                    onClick={() => onChangeAutoInstallUpdates(!autoInstallUpdates)}
                    className="kp-switch"
                  >
                    <span className="kp-switch-thumb" />
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl kp-panel space-y-2.5">
                <label
                  htmlFor="settings-repo-slug"
                  className="block text-xs font-medium text-[#98989d]"
                >
                  Güncelleme GitHub Deposu (kullanıcı/depo)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="settings-repo-slug"
                    type="text"
                    value={repoDraft}
                    onChange={(e) => setRepoDraft(e.target.value)}
                    placeholder="ClansqS/ClansqS"
                    className="flex-1 h-9 px-4 rounded-full bg-black hairline text-xs font-mono text-[#f5f5f7]"
                  />
                  <button
                    type="button"
                    onClick={() => onChangeUpdateRepo(repoDraft.trim())}
                    className="h-9 px-4 rounded-full kp-mode-cta text-white text-xs font-semibold whitespace-nowrap apple-press"
                  >
                    Kaydet
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl kp-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#f5f5f7]">Kurulum Sihirbazı</p>
                  <p className="text-xs text-[#98989d]">
                    Kullanım modunu, arayüz özelleştirmelerini ve başlangıç paketini adım adım baştan ayarlayın.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWizard();
                  }}
                  className="h-9 px-5 rounded-full kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 apple-press"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Sihirbazı Başlat
                </button>
              </div>

              <div className="p-5 rounded-2xl kp-panel space-y-3">
                <p className="text-sm font-semibold text-[#f5f5f7]">
                  Tam Yedekleme ve Geri Yükleme
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON Yedek İndir
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Yedekten Geri Yükle
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportBackup(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="p-5 rounded-2xl kp-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#f5f5f7]">Fabrika Ayarlarına Dön</p>
                  <p className="text-xs text-[#98989d]">
                    Özel eklenen öğeleri ve seçimleri başlangıç durumuna sıfırlar.
                  </p>
                </div>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="h-9 px-4 rounded-full bg-[#ff453a]/15 hover:bg-[#ff453a]/25 text-[#ff6961] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Varsayılanları Sıfırla
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="h-9 px-3.5 rounded-full bg-[#1c1c1e] text-xs text-[#98989d]"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetDefaults();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="h-9 px-4 rounded-full bg-[#ff453a] text-white text-xs font-semibold"
                    >
                      Evet, Sıfırla
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
