import { useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookmarkPlus,
  Download,
  Gauge,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { PRESET_PACKS } from '../data/catalog';
import type { NavSection, PresetPack } from '../types';
import { triggerFileDownload } from '../utils/scripts';
import keynoteHeroImg from '../assets/images/hero_keynote_studio_1798827156882.jpg';
import heroObsidianImg from '../assets/images/hero_obsidian_workstation_1798826065510.jpg';
import archVisualImg from '../assets/images/visual_system_architecture_1798826065401.jpg';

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
  const [keynoteImgOk, setKeynoteImgOk] = useState(true);
  const [obsidianImgOk, setObsidianImgOk] = useState(true);
  const [archImgOk, setArchImgOk] = useState(true);

  const totalSelected = selectedItemCount + selectedTweakCount;
  const progressPct = totalItems > 0 ? Math.min(100, Math.round((installedCount / totalItems) * 100)) : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);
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
    <div className="space-y-16 pb-8 animate-view-enter">
      {/* 1. Centered Apple-Website Style Keynote Product Hero */}
      <section className="relative rounded-[36px] overflow-hidden bg-black hairline">
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,rgba(10,132,255,0.18),transparent_70%)] pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 px-6 sm:px-12 pt-12 sm:pt-16 pb-6 text-center max-w-3xl mx-auto space-y-5">
          <p className="text-[13px] font-medium tracking-wide text-[#98989d] animate-stagger-in stagger-0">
            Kurulum Pro · Resmi kaynaklı Windows çalışma merkezi
          </p>
          <h1 className="text-[36px] sm:text-[48px] lg:text-[56px] font-semibold leading-[1.04] tracking-[-0.03em] text-[#f5f5f7] animate-stagger-in stagger-1">
            Yeni sisteminiz. İlk günden kusursuz.
          </h1>
          <p className="text-base sm:text-[17px] leading-[1.65] text-[#98989d] max-w-2xl mx-auto animate-stagger-in stagger-2">
            Format sonrası ihtiyaç duyduğunuz uygulamaları, sürücüleri ve sistem iyileştirmelerini
            tek pakette toplayın; reklam veya gereksiz ek yazılım olmadan dakikalar içinde kurun.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-3 animate-stagger-in stagger-3">
            <button
              type="button"
              onClick={onOpenScript}
              className="group h-12 px-7 rounded-full bg-gradient-to-b from-[#1e90ff] to-[#0a84ff] hover:from-[#409cff] hover:to-[#0a84ff] text-white text-sm font-semibold inline-flex items-center gap-2.5 whitespace-nowrap apple-press shadow-[0_14px_34px_-10px_rgba(10,132,255,0.85),inset_0_1px_0_rgba(255,255,255,0.28)]"
            >
              <span className="tabular-nums">
                Paketi Başlat{totalSelected > 0 ? ` (${totalSelected})` : ''}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="h-12 px-6 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <span>Uygulamaları Keşfet</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="h-12 px-5 rounded-full text-[#409cff] hover:text-white hover:bg-[#0a84ff]/15 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Plus className="w-4 h-4" />
              <span>Özel Öğe Ekle</span>
            </button>
          </div>
        </div>

        {/* Seamless OLED Stage Product Photography */}
        <div className="relative mx-auto max-w-4xl px-4 sm:px-10 pt-2">
          {keynoteImgOk ? (
            <div className="relative overflow-hidden rounded-t-[24px]">
              <img
                src={keynoteHeroImg}
                alt="Anodize siyah iş istasyonu kasası ve kavisli stüdyo ekranı"
                referrerPolicy="no-referrer"
                onError={() => setKeynoteImgOk(false)}
                className="w-full h-[240px] sm:h-[310px] lg:h-[350px] object-cover object-center select-none pointer-events-none"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/75 pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-black to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-black to-transparent pointer-events-none"
                aria-hidden="true"
              />
            </div>
          ) : (
            <div
              className="h-32 bg-[radial-gradient(ellipse_at_bottom,rgba(10,132,255,0.22),transparent_70%)]"
              aria-hidden="true"
            />
          )}
        </div>
      </section>

      {/* 2. Unboxed Website Proof Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 lg:gap-y-0 lg:divide-x lg:divide-white/[0.08] py-4 hairline-b pb-10">
        <div className="lg:pr-8 space-y-1">
          <p className="text-xs text-[#98989d]">Seçili Paket</p>
          <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">{totalSelected}</p>
          <p className="text-xs text-[#636366] tabular-nums">
            {selectedItemCount} paket · {selectedTweakCount} ayar
          </p>
        </div>

        <div className="lg:px-8 space-y-1">
          <p className="text-xs text-[#98989d]">Kurulum Tamamlama</p>
          <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">%{progressPct}</p>
          <p className="text-xs text-[#636366] tabular-nums">
            {installedCount} / {totalItems} öğe hazır
          </p>
        </div>

        <div className="lg:px-8 space-y-1">
          <p className="text-xs text-[#98989d]">Resmi Katalog</p>
          <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">{totalItems}</p>
          <p className="text-xs text-[#636366] tabular-nums">
            {customCount > 0 ? `${customCount} özel öğe dahil` : 'Doğrudan üretici bağlantısı'}
          </p>
        </div>

        <div className="lg:pl-8 space-y-1">
          <p className="text-xs text-[#98989d]">Kayıtlı Profiller</p>
          <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">{allProfiles.length}</p>
          <p className="text-xs text-[#636366] tabular-nums">
            {customProfiles.length} size özel · Yerel
          </p>
        </div>
      </section>

      {/* 3. Editorial Capabilities Bento Section ("Site Gibi" Storytelling) */}
      <section className="space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <h2 className="text-3xl sm:text-[36px] font-semibold tracking-tight text-[#f5f5f7]">
            Her şey düşünülmüş tek bir akış.
          </h2>
          <p className="text-[15px] leading-relaxed text-[#98989d]">
            Üçüncü parti reklam yazılımları olmadan, resmi Winget kaynaklarından sessiz kurulum ve canlı ilerleme takibi.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Wide Bento: Live Completion Ring + Direct Navigation */}
          <div className="lg:col-span-7 p-8 sm:p-10 rounded-[32px] kp-panel flex flex-col justify-between gap-8">
            <div className="flex flex-col sm:flex-row sm:items-center gap-7">
              <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                <svg className="w-28 h-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="#30d158"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{
                      transition: 'stroke-dashoffset 680ms cubic-bezier(0.32, 0.72, 0, 1)',
                      filter:
                        progressPct > 0 ? 'drop-shadow(0 0 10px rgba(48, 209, 88, 0.42))' : 'none',
                    }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-semibold text-[#f5f5f7] tabular-nums">
                    %{progressPct}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#409cff]">01. Akıllı Kurulum Takibi</p>
                <h3 className="text-2xl font-semibold text-[#f5f5f7]">
                  Format sonrası kaldığınız yeri hiç kaybetmeyin.
                </h3>
                <p className="text-sm leading-relaxed text-[#98989d]">
                  Kurulan programları ve tamamlanan Windows adımlarını işaretleyin; bir sonraki kurulumunuzda tek JSON dosyasıyla aynı düzeni geri yükleyin.
                </p>
              </div>
            </div>

            <div className="pt-6 hairline-t flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('apps')}
                className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold whitespace-nowrap apple-press"
              >
                Uygulamalar ({totalItems})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('drivers')}
                className="h-10 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium whitespace-nowrap apple-press"
              >
                Sürücüler
              </button>
              <button
                type="button"
                onClick={() => onNavigate('checklist')}
                className="h-10 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium whitespace-nowrap apple-press"
              >
                Kontrol Listesi
              </button>
              <button
                type="button"
                onClick={() => onNavigate('updates')}
                className="h-10 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#0a84ff]" />
                Güncellemeler
              </button>
            </div>
          </div>

          {/* Right Feature Visual Bento */}
          <button
            type="button"
            onClick={() => onNavigate('drivers')}
            className="lg:col-span-5 group relative rounded-[32px] overflow-hidden kp-panel kp-surface-hover text-left min-h-[300px] flex flex-col justify-end p-8 sm:p-10 apple-press"
          >
            {obsidianImgOk ? (
              <img
                src={heroObsidianImg}
                alt="Anodize alüminyum soğutma kanalları"
                referrerPolicy="no-referrer"
                onError={() => setObsidianImgOk(false)}
                className="absolute inset-0 w-full h-full object-cover opacity-85 transition-transform duration-500 ease-out group-hover:scale-[1.03] pointer-events-none select-none"
              />
            ) : (
              <div
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(10,132,255,0.22),transparent_65%)] pointer-events-none"
                aria-hidden="true"
              />
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black via-black/78 to-black/15 pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative z-10 space-y-2.5">
              <p className="text-xs font-medium text-[#409cff]">02. Sürücü ve Çalışma Zamanı</p>
              <h3 className="text-2xl font-semibold leading-snug text-[#f5f5f7]">
                Eksiksiz donanım ve oyun kütüphaneleri.
              </h3>
              <p className="text-sm text-[#98989d] leading-relaxed">
                Visual C++, .NET ve ekran kartı sürücülerini tek tıkla doğrulayın.
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0a84ff] pt-1">
                Sürücü Kataloğunu Aç
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* 4. Full-Bleed Website Mid-Page Hardware Showcase */}
      <section className="relative rounded-[36px] overflow-hidden kp-panel min-h-[340px] flex items-center">
        {archImgOk ? (
          <img
            src={archVisualImg}
            alt="Sistem donanım ve bellek mimarisi"
            referrerPolicy="no-referrer"
            onError={() => setArchImgOk(false)}
            className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none select-none"
          />
        ) : null}
        <div
          className="absolute inset-0 bg-gradient-to-r from-black via-black/88 md:via-black/72 to-black/25 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 p-8 sm:p-12 lg:p-14 max-w-2xl space-y-6">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#409cff]">03. Canlı Donanım ve Bakım Merkezi</p>
            <h2 className="text-3xl sm:text-[38px] font-semibold leading-[1.1] tracking-tight text-[#f5f5f7]">
              Bilgisayarınızın tüm gücünü görün.
            </h2>
            <p className="text-[15px] leading-relaxed text-[#98989d]">
              Anakart, BIOS, disk sağlığı, ölü piksel ve oyun gecikmesini ek program kurmadan doğrudan masaüstü uygulamanızdan yönetin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('system')}
              className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              Sistem Özellikleri
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('performance')}
              className="h-10 px-4 rounded-full bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Gauge className="w-3.5 h-3.5 text-[#409cff]" />
              Oyun & Performans
            </button>
            <button
              type="button"
              onClick={() => onNavigate('cleaner')}
              className="h-10 px-4 rounded-full bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#409cff]" />
              Temizlik & Ağ
            </button>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="h-10 px-4 rounded-full bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Wrench className="w-3.5 h-3.5 text-[#409cff]" />
              Bakım
            </button>
            <button
              type="button"
              onClick={() => onNavigate('diagnostics')}
              className="h-10 px-4 rounded-full bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Activity className="w-3.5 h-3.5 text-[#409cff]" />
              Donanım Testleri
            </button>
          </div>
        </div>
      </section>

      {/* 5. Curated Setup Profiles Showcase */}
      <section className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-3xl font-semibold tracking-tight text-[#f5f5f7]">
              Hazır Kurulum Senaryoları
            </h2>
            <p className="text-sm text-[#98989d] max-w-xl">
              Kullanım amacınıza göre özenle hazırlanmış profilleri tek dokunuşla uygulayın veya mevcut listenizi profil olarak saklayın.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <button
              type="button"
              onClick={() => profileInputRef.current?.click()}
              className="h-10 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Upload className="w-3.5 h-3.5 text-[#98989d]" />
              İçe Aktar
            </button>
            <button
              type="button"
              onClick={() => setShowProfileForm((v) => !v)}
              className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-[0_10px_24px_-10px_rgba(10,132,255,0.8)]"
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

        {showProfileForm && (
          <form
            onSubmit={handleSaveNewProfile}
            className="p-6 rounded-[28px] kp-panel flex flex-col sm:flex-row items-stretch sm:items-center gap-3 animate-modal-enter"
          >
            <input
              type="text"
              value={profileTitle}
              onChange={(e) => setProfileTitle(e.target.value)}
              placeholder="Profil adı (Örn: Stüdyo veya Ev PC)"
              autoFocus
              className="flex-1 h-11 px-5 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none"
            />
            <input
              type="text"
              value={profileSubtitle}
              onChange={(e) => setProfileSubtitle(e.target.value)}
              placeholder="Kısa açıklama (isteğe bağlı)"
              className="flex-[1.4] h-11 px-5 rounded-full bg-black hairline text-sm text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={totalSelected === 0}
                className="h-11 px-6 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap apple-press"
              >
                Kaydet
              </button>
              <button
                type="button"
                onClick={() => setShowProfileForm(false)}
                className="h-11 px-4 rounded-full text-xs text-[#98989d] hover:text-white hover:bg-[#1c1c1e] apple-press"
              >
                İptal
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {allProfiles.map((preset, idx) => (
            <div
              key={preset.id}
              className={`flex flex-col justify-between p-8 rounded-[30px] kp-panel kp-surface-hover min-h-[208px] animate-stagger-in stagger-${Math.min(idx, 10)}`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#636366] tabular-nums">
                    {preset.isCustom
                      ? 'Size Özel Profil'
                      : `${String(idx - customProfiles.length + 1).padStart(2, '0')}. Hazır Senaryo`}{' '}
                    · {preset.itemIds.length} öğe · {preset.tweakIds.length} ayar
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleExportSingleProfile(preset)}
                      title="Profili JSON olarak paylaş"
                      aria-label={`${preset.title} profilini dışa aktar`}
                      className="p-2 rounded-full text-[#636366] hover:text-[#f5f5f7] hover:bg-[#2c2c2e] apple-press"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(preset.id)}
                        aria-label={`${preset.title} profilini sil`}
                        className="p-2 rounded-full text-[#636366] hover:text-[#ff453a] hover:bg-[#2c2c2e] apple-press"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-semibold text-[#f5f5f7]">{preset.title}</h3>
                  <p className="text-sm leading-relaxed text-[#98989d]">{preset.subtitle}</p>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="h-10 px-6 rounded-full bg-[#0a84ff]/15 hover:bg-[#0a84ff] text-[#409cff] hover:text-white border border-[#0a84ff]/35 text-xs font-semibold whitespace-nowrap apple-press"
                >
                  Profili Uygula
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Closing Website Conversion & Backup Strip */}
      <section className="rounded-[34px] kp-panel p-9 sm:p-12 text-center space-y-6">
        <div className="max-w-xl mx-auto space-y-2.5">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#f5f5f7]">
            Kurulumunuzu yedekleyin veya hemen başlatın.
          </h2>
          <p className="text-sm leading-relaxed text-[#98989d]">
            Özel uygulamalarınızı, kayıtlı profillerinizi ve kontrol listesi ilerlemenizi tek JSON
            dosyasında saklayıp dilediğiniz bilgisayara taşıyın.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenScript}
            className="h-11 px-6 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press shadow-[0_12px_26px_-10px_rgba(10,132,255,0.85)]"
          >
            <span>Paketi Aç ({totalSelected})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="h-11 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Download className="w-3.5 h-3.5" />
            Dışa Aktar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-11 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Upload className="w-3.5 h-3.5" />
            İçe Aktar
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="h-11 px-4 rounded-full text-[#98989d] hover:text-[#f5f5f7] hover:bg-[#1c1c1e] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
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
