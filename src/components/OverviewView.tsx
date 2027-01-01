import { useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRESET_PACKS } from '../data/catalog';
import type { NavSection, PresetPack } from '../types';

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
  onDeleteProfile: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDefaults: () => void;
}

import heroObsidianImg from '../assets/images/hero_obsidian_hardware_1798814621390.jpg';

const HERO_IMAGE = heroObsidianImg;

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
  onDeleteProfile,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
}: OverviewViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  return (
    <div className="space-y-10 animate-view-enter">
      {/* Hero Banner */}
      <section className="relative rounded-3xl overflow-hidden bg-black hairline min-h-[320px] flex items-center">
        <img
          src={HERO_IMAGE}
          alt="Fırçalanmış siyah alüminyum donanım detayı"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-90 pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-black via-black/90 md:via-black/75 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 p-8 md:p-12 max-w-xl space-y-5">
          <p className="text-xs font-medium tracking-wide text-[#a1a1a6]">
            Resmi kaynaklar · Yerel çalışma · Yedeklenebilir liste
          </p>
          <h1 className="text-3xl md:text-[42px] font-semibold leading-[1.12] tracking-tight text-[#f5f5f7]">
            Format sonrası temiz başlangıç.
          </h1>
          <p className="text-[15px] leading-relaxed text-[#a1a1a6]">
            Uygulamaları ve sürücüleri resmi sitelerinden toplayın, kendi profillerinizi kaydedin,
            donanımınızı test edin ve tek PowerShell betiğiyle kurulumu tamamlayın.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenScript}
              className="h-11 px-5 rounded-full bg-[#0a84ff] hover:bg-[#3399ff] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <span>
                Paketi Oluştur{selectedItemCount + selectedTweakCount > 0 ? ` (${selectedItemCount + selectedTweakCount})` : ''}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="h-11 px-5 rounded-full bg-[#1c1c1e]/90 hover:bg-[#252529] text-[#f5f5f7] hairline text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <Plus className="w-4 h-4" />
              <span>Özel Öğe Ekle</span>
            </button>
          </div>
        </div>
      </section>

      {/* Clean Unboxed KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-8 py-6 hairline-b">
        <div className="space-y-1">
          <p className="text-xs text-[#a1a1a6]">Seçili Öğe ve Ayar</p>
          <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums">
            {selectedItemCount + selectedTweakCount}
          </p>
          <p className="text-xs text-[#76767d] tabular-nums">
            {selectedItemCount} paket · {selectedTweakCount} optimizasyon
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#a1a1a6]">Kuruldu İşaretlenen</p>
          <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums">
            {installedCount}
            <span className="text-base font-normal text-[#76767d]"> / {totalItems}</span>
          </p>
          <div className="h-1 w-full max-w-[160px] rounded-full bg-white/[0.08] overflow-hidden mt-2">
            <div
              className="h-full bg-[#30d158] rounded-full animate-bar-grow"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#a1a1a6]">Katalog Boyutu</p>
          <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums">{totalItems}</p>
          <p className="text-xs text-[#76767d]">Doğrulanmış resmi bağlantı</p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#a1a1a6]">Özel Öğe & Profil</p>
          <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums">
            {customCount} · {customProfiles.length}
          </p>
          <p className="text-xs text-[#76767d]">Tarayıcıda yerel saklanır</p>
        </div>
      </section>

      {/* Preset Packs + Save Custom Profile */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#f5f5f7]">Kurulum Profilleri</h2>
            <p className="text-sm text-[#a1a1a6] mt-1">
              Hazır profilleri uygulayın veya mevcut seçimlerinizi "Ev PC / İş Laptopu" gibi özel profil olarak kaydedin.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowProfileForm((v) => !v)}
              className="h-9 px-3.5 rounded-xl bg-[#1c1c1e] hover:bg-[#252529] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#0a84ff]" />
              Mevcut Seçimi Kaydet
            </button>
          </div>
        </div>

        {showProfileForm && (
          <form
            onSubmit={handleSaveNewProfile}
            className="p-5 rounded-2xl bg-[#141416] hairline flex flex-col sm:flex-row items-stretch sm:items-center gap-3 animate-modal-enter"
          >
            <input
              type="text"
              value={profileTitle}
              onChange={(e) => setProfileTitle(e.target.value)}
              placeholder="Profil adı (Örn: Ev PC)"
              autoFocus
              className="flex-1 h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none"
            />
            <input
              type="text"
              value={profileSubtitle}
              onChange={(e) => setProfileSubtitle(e.target.value)}
              placeholder="Kısa açıklama (isteğe bağlı)"
              className="flex-[1.5] h-10 px-3 rounded-xl bg-[#0b0b0d] hairline text-sm text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={selectedItemCount + selectedTweakCount === 0}
                className="h-10 px-4 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap apple-press"
              >
                Kaydet
              </button>
              <button
                type="button"
                onClick={() => setShowProfileForm(false)}
                className="h-10 px-3 rounded-xl text-xs text-[#a1a1a6] hover:text-white"
              >
                İptal
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {allProfiles.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between p-6 rounded-2xl bg-[#141416] hover:bg-[#1a1a1d] hairline transition-colors duration-200"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#76767d] tabular-nums">
                    {preset.isCustom ? 'Özel · ' : ''}
                    {preset.itemIds.length} öğe · {preset.tweakIds.length} ayar
                  </p>
                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(preset.id)}
                      aria-label={`${preset.title} profilini sil`}
                      className="p-1 rounded-lg text-[#76767d] hover:text-[#ff453a] hover:bg-[#252529]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <h3 className="text-lg font-semibold text-[#f5f5f7]">{preset.title}</h3>
                <p className="text-sm leading-relaxed text-[#a1a1a6]">{preset.subtitle}</p>
              </div>
              <div className="pt-6">
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="w-full h-10 px-4 rounded-xl bg-[#252529] hover:bg-[#0a84ff] text-[#f5f5f7] hover:text-white text-sm font-medium whitespace-nowrap apple-press"
                >
                  Profili Uygula
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Jump Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('drivers')}
          className="text-left p-5 rounded-2xl bg-[#0e0e10] hover:bg-[#161618] hairline transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">Resmi Sürücüler</h3>
            <p className="text-xs leading-relaxed text-[#a1a1a6]">
              GPU, chipset ve zorunlu çalışma zamanı paketleri.
            </p>
          </div>
          <span className="text-xs font-medium text-[#0a84ff] inline-flex items-center gap-1">
            Aç <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diagnostics')}
          className="text-left p-5 rounded-2xl bg-[#0e0e10] hover:bg-[#161618] hairline transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">Donanım Testleri</h3>
            <p className="text-xs leading-relaxed text-[#a1a1a6]">
              Ölü piksel, klavye, fare Hz ve stereo ses testi.
            </p>
          </div>
          <span className="text-xs font-medium text-[#0a84ff] inline-flex items-center gap-1">
            Test et <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('checklist')}
          className="text-left p-5 rounded-2xl bg-[#0e0e10] hover:bg-[#161618] hairline transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">Kontrol Listesi</h3>
            <p className="text-xs leading-relaxed text-[#a1a1a6]">
              XMP, Hz, güncelleme ve geri yükleme noktası adımları.
            </p>
          </div>
          <span className="text-xs font-medium text-[#0a84ff] inline-flex items-center gap-1">
            İlerle <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('cleaner')}
          className="text-left p-5 rounded-2xl bg-[#0e0e10] hover:bg-[#161618] hairline transition-colors apple-press flex flex-col justify-between gap-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">Temizlik & DNS</h3>
            <p className="text-xs leading-relaxed text-[#a1a1a6]">
              Klasör analizi, önbellek temizliği ve ağ araçları.
            </p>
          </div>
          <span className="text-xs font-medium text-[#0a84ff] inline-flex items-center gap-1">
            İncele <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      {/* Portable Backup Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-[#141416] hairline">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[#f5f5f7]">USB İçin Liste ve Profil Yedekleme</h3>
          <p className="text-sm text-[#a1a1a6]">
            Eklediğiniz özel uygulamaları, profilleri ve kontrol listesi ilerlemenizi JSON olarak saklayıp geri yükleyin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="h-9 px-4 rounded-xl bg-[#252529] hover:bg-[#323236] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Download className="w-3.5 h-3.5" />
            Dışa Aktar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-4 rounded-xl bg-[#252529] hover:bg-[#323236] text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Upload className="w-3.5 h-3.5" />
            İçe Aktar
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="h-9 px-3 rounded-xl text-[#a1a1a6] hover:text-[#f5f5f7] hover:bg-[#252529] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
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
