import { useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Download,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRESET_PACKS } from '../data/catalog';
import type { NavSection, PresetPack } from '../types';
import { triggerFileDownload } from '../utils/scripts';
import heroGraphiteImg from '../assets/images/hero_graphite_workstation_1798823852723.jpg';

interface OverviewViewProps {
  totalItems: number;
  customCount: number;
  selectedItemCount: number;
  selectedTweakCount: number;
  installedCount: number;
  customProfiles: PresetPack[];
  onNavigate: (section: NavSection) => void;
  onOpenScript: () => void;
  onOpenAddModal: () => void;
  onApplyPreset: (preset: PresetPack) => void;
  onSaveProfile: (title: string, subtitle: string) => void;
  onImportProfile: (file: File) => void;
  onDeleteProfile: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

export function OverviewView({
  totalItems,
  customCount,
  selectedItemCount,
  selectedTweakCount,
  installedCount,
  customProfiles,
  onNavigate,
  onOpenScript,
  onOpenAddModal,
  onApplyPreset,
  onSaveProfile,
  onImportProfile,
  onDeleteProfile,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
  onNotify,
}: OverviewViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileInputRef = useRef<HTMLInputElement | null>(null);
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [profileTitle, setProfileTitle] = useState('');
  const [profileSubtitle, setProfileSubtitle] = useState('');

  const progressPct = totalItems > 0 ? Math.min(100, Math.round((installedCount / totalItems) * 100)) : 0;
  const allProfiles = [...customProfiles, ...PRESET_PACKS];

  function handleSaveNewProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profileTitle.trim()) return;
    onSaveProfile(
      profileTitle.trim(),
      profileSubtitle.trim() || `${selectedItemCount} uygulama/sürücü ve ${selectedTweakCount} ayar içeren özel profil.`
    );
    setProfileTitle('');
    setProfileSubtitle('');
    setShowProfileForm(false);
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
    triggerFileDownload(`profil-${slug || 'ozel'}.json`, payload, 'application/json;charset=utf-8');
    onNotify(`${preset.title} profili JSON olarak dışa aktarıldı.`);
  }

  return (
    <div className="space-y-10 animate-view-enter">
      {/* Redesigned Titanium Graphite Hero */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0a0c10] hairline min-h-[340px] flex items-center">
        <img
          src={heroGraphiteImg}
          alt="Fırçalanmış titanyum soğutma kanatları ve hassas işlenmiş kenar"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-95 pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/88 md:via-[#08090c]/70 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 p-8 md:p-12 max-w-xl space-y-5">
          <p className="text-xs font-medium tracking-wide text-[#9ba4b5]">
            Resmi kaynaklar · Tamamen yerel · Taşınabilir profiller
          </p>
          <h1 className="text-3xl md:text-[44px] font-semibold leading-[1.08] tracking-tight text-[#f4f6fa]">
            Format sonrası tek merkezden kurulum.
          </h1>
          <p className="text-[15px] leading-relaxed text-[#9ba4b5]">
            Uygulamaları ve sürücüleri güvenle kurun, performansı ayarlayın, önbelleği temizleyin
            ve sürücülerinizi yedekleyin.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenScript}
              className="h-11 px-5 rounded-full bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <span>
                Paketi Aç
                {selectedItemCount + selectedTweakCount > 0
                  ? ` (${selectedItemCount + selectedTweakCount})`
                  : ''}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="h-11 px-5 rounded-full bg-[#1a1f28]/90 hover:bg-[#222834] text-[#f4f6fa] hairline text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <Plus className="w-4 h-4" />
              <span>Özel Öğe Ekle</span>
            </button>
          </div>
        </div>
      </section>

      {/* Unboxed KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-8 pb-7 hairline-b">
        <div className="space-y-1">
          <p className="text-xs text-[#9ba4b5]">Seçili Öğe ve Ayar</p>
          <p className="text-2xl font-semibold text-[#f4f6fa] tabular-nums">
            {selectedItemCount + selectedTweakCount}
          </p>
          <p className="text-xs text-[#6c7587] tabular-nums">
            {selectedItemCount} paket · {selectedTweakCount} ayar
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#9ba4b5]">Kuruldu İşaretlenen</p>
          <p className="text-2xl font-semibold text-[#f4f6fa] tabular-nums">
            {installedCount}
            <span className="text-base font-normal text-[#6c7587]"> / {totalItems}</span>
          </p>
          <div className="h-1.5 w-full max-w-[160px] rounded-full bg-white/[0.08] overflow-hidden mt-2">
            <div
              className="h-full bg-[#22c55e] rounded-full animate-bar-grow"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#9ba4b5]">Katalog Boyutu</p>
          <p className="text-2xl font-semibold text-[#f4f6fa] tabular-nums">{totalItems}</p>
          <p className="text-xs text-[#6c7587]">Resmi üretici bağlantıları</p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#9ba4b5]">Özel Öğe & Profil</p>
          <p className="text-2xl font-semibold text-[#f4f6fa] tabular-nums">
            {customCount} · {customProfiles.length}
          </p>
          <p className="text-xs text-[#6c7587]">Yerel depolanır</p>
        </div>
      </section>

      {/* Preset Packs + Shareable Custom Profiles */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#f4f6fa]">Hazır ve Kayıtlı Profiller</h2>
            <p className="text-sm text-[#9ba4b5] mt-1">
              Tek tıkla uygulayın, kendi kurulum profilinizi kaydedin veya JSON dosyası olarak paylaşın.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => profileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-xl bg-[#1a1f28] hover:bg-[#222834] hairline text-xs font-medium text-[#f4f6fa] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Upload className="w-3.5 h-3.5 text-[#9ba4b5]" />
              Profil İçe Aktar
            </button>
            <button
              type="button"
              onClick={() => setShowProfileForm((v) => !v)}
              className="h-9 px-3.5 rounded-xl bg-[#1a1f28] hover:bg-[#222834] hairline text-xs font-medium text-[#f4f6fa] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#3b82f6]" />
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

        {showProfileForm && (
          <form
            onSubmit={handleSaveNewProfile}
            className="p-5 rounded-2xl kp-surface flex flex-col sm:flex-row items-stretch sm:items-center gap-3 animate-modal-enter"
          >
            <input
              type="text"
              value={profileTitle}
              onChange={(e) => setProfileTitle(e.target.value)}
              placeholder="Profil adı (Örn: Ev PC)"
              autoFocus
              className="flex-1 h-10 px-3 rounded-xl bg-[#0a0c10] hairline text-sm text-[#f4f6fa] placeholder:text-[#6c7587] focus:border-[#3b82f6] focus:outline-none"
            />
            <input
              type="text"
              value={profileSubtitle}
              onChange={(e) => setProfileSubtitle(e.target.value)}
              placeholder="Kısa açıklama (isteğe bağlı)"
              className="flex-[1.5] h-10 px-3 rounded-xl bg-[#0a0c10] hairline text-sm text-[#f4f6fa] placeholder:text-[#6c7587] focus:border-[#3b82f6] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={selectedItemCount + selectedTweakCount === 0}
                className="h-10 px-4 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap apple-press"
              >
                Kaydet
              </button>
              <button
                type="button"
                onClick={() => setShowProfileForm(false)}
                className="h-10 px-3 rounded-xl text-xs text-[#9ba4b5] hover:text-white"
              >
                İptal
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {allProfiles.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between p-5 rounded-2xl kp-surface kp-surface-hover transition-colors duration-200"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#6c7587] tabular-nums">
                    {preset.isCustom ? 'Özel · ' : ''}
                    {preset.itemIds.length} öğe · {preset.tweakIds.length} ayar
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleExportSingleProfile(preset)}
                      title="Profili JSON olarak paylaş"
                      aria-label={`${preset.title} profilini dışa aktar`}
                      className="p-1.5 rounded-lg text-[#6c7587] hover:text-[#f4f6fa] hover:bg-[#222834]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(preset.id)}
                        aria-label={`${preset.title} profilini sil`}
                        className="p-1.5 rounded-lg text-[#6c7587] hover:text-[#ef4444] hover:bg-[#222834]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <h3 className="text-base font-semibold text-[#f4f6fa]">{preset.title}</h3>
                <p className="text-xs leading-relaxed text-[#9ba4b5]">{preset.subtitle}</p>
              </div>
              <div className="pt-5">
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="w-full h-9 px-4 rounded-xl bg-[#222834] hover:bg-[#3b82f6] text-[#f4f6fa] hover:text-white text-xs font-medium whitespace-nowrap apple-press"
                >
                  Profili Uygula
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Jump Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('performance')}
          className="text-left p-5 rounded-2xl kp-surface kp-surface-hover transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f4f6fa]">Oyun & Performans</h3>
            <p className="text-xs leading-relaxed text-[#9ba4b5]">
              Güç planı, Oyun Modu, servisler ve canlı ping testi.
            </p>
          </div>
          <span className="text-xs font-medium text-[#60a5fa] inline-flex items-center gap-1">
            Aç <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('cleaner')}
          className="text-left p-5 rounded-2xl kp-surface kp-surface-hover transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f4f6fa]">Temp Temizleyici</h3>
            <p className="text-xs leading-relaxed text-[#9ba4b5]">
              Gerçek önbellek boyutlarını tara ve güvenle sil.
            </p>
          </div>
          <span className="text-xs font-medium text-[#60a5fa] inline-flex items-center gap-1">
            Tara <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('maintenance')}
          className="text-left p-5 rounded-2xl kp-surface kp-surface-hover transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f4f6fa]">Bakım & Yedekleme</h3>
            <p className="text-xs leading-relaxed text-[#9ba4b5]">
              Program kaldır, sürücü/Wi-Fi yedekle, SFC/pil raporu al.
            </p>
          </div>
          <span className="text-xs font-medium text-[#60a5fa] inline-flex items-center gap-1">
            Yönet <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diagnostics')}
          className="text-left p-5 rounded-2xl kp-surface kp-surface-hover transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f4f6fa]">Donanım Testleri</h3>
            <p className="text-xs leading-relaxed text-[#9ba4b5]">
              Ölü piksel, klavye, fare Hz ve stereo ses testi.
            </p>
          </div>
          <span className="text-xs font-medium text-[#60a5fa] inline-flex items-center gap-1">
            Test et <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      {/* Portable Full Backup Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl kp-surface">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[#f4f6fa]">Tam Liste ve Ayar Yedekleme</h3>
          <p className="text-sm text-[#9ba4b5]">
            Tüm özel uygulamalarınızı, profillerinizi ve kontrol listesi ilerlemenizi tek JSON dosyasında saklayın.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="h-9 px-4 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Download className="w-3.5 h-3.5" />
            Dışa Aktar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-4 rounded-xl bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Upload className="w-3.5 h-3.5" />
            İçe Aktar
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="h-9 px-3 rounded-xl text-[#9ba4b5] hover:text-[#f4f6fa] hover:bg-[#222834] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            title="Varsayılan listeye sıfırla"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sıfırla
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
          />
        </div>
      </section>
    </div>
  );
}
