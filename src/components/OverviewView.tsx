import { useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Gamepad2,
  Gauge,
  HardDrive,
  ListChecks,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Upload,
  Wrench,
} from 'lucide-react';
import { USAGE_MODES } from '../data/modes';
import type { NavSection, UsageMode } from '../types';
import { InlineMascotPeek } from './GamerMascot';
import keynoteHeroImg from '../assets/images/hero_keynote_studio_1798827156882.jpg';
import heroObsidianImg from '../assets/images/hero_obsidian_workstation_1798826065510.jpg';
import archVisualImg from '../assets/images/visual_system_architecture_1798826065401.jpg';

interface OverviewViewProps {
  totalItems: number;
  customCount: number;
  selectedItemCount: number;
  selectedTweakCount: number;
  installedCount: number;
  usageMode: UsageMode;
  mascotEnabled: boolean;
  onNavigate: (section: NavSection) => void;
  onOpenScript: () => void;
  onOpenAddModal: () => void;
  onOpenSettings: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDefaults: () => void;
}

export function OverviewView({
  totalItems,
  customCount,
  selectedItemCount,
  selectedTweakCount,
  installedCount,
  usageMode,
  mascotEnabled,
  onNavigate,
  onOpenScript,
  onOpenAddModal,
  onOpenSettings,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
}: OverviewViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [keynoteImgOk, setKeynoteImgOk] = useState(true);
  const [obsidianImgOk, setObsidianImgOk] = useState(true);
  const [archImgOk, setArchImgOk] = useState(true);

  const totalSelected = selectedItemCount + selectedTweakCount;
  const progressPct =
    totalItems > 0 ? Math.min(100, Math.round((installedCount / totalItems) * 100)) : 0;
  const modeDef = USAGE_MODES[usageMode] || USAGE_MODES.gamer;

  const hiddenBackupInput = (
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
  );

  /* ============================================================================
     1. OYUNCU (GAMER) — Esports Arena Cockpit & Telemetry Matrix
     ============================================================================ */
  if (usageMode === 'gamer') {
    return (
      <div className="space-y-8 pb-8 animate-view-enter">
        {hiddenBackupInput}

        {/* Asymmetric 12-Col Esports Cockpit Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 p-7 sm:p-10 rounded-[22px] kp-panel flex flex-col justify-between gap-7 relative overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 65% 55% at 15% 0%, rgba(10, 132, 255, 0.16), transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div className="relative z-10 space-y-4">
              <p className="text-xs font-medium text-[#52a8ff]">{modeDef.heroKicker}</p>
              <h1 className="text-3xl sm:text-[42px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#f5f5f7]">
                {modeDef.heroTitle}
              </h1>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#98989d] max-w-xl">
                {modeDef.heroSubtitle}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenScript}
                  className="group h-11 px-6 rounded-full kp-mode-cta text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
                >
                  <Terminal className="w-4 h-4" />
                  <span className="tabular-nums">
                    {modeDef.primaryCtaLabel}
                    {totalSelected > 0 ? ` (${totalSelected})` : ''}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('performance')}
                  className="h-11 px-5 rounded-full bg-[#14171f] hover:bg-[#1e2330] hairline text-[#f5f5f7] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press shadow-[0_4px_16px_rgba(10,132,255,0.2)]"
                >
                  <Gamepad2 className="w-4 h-4 text-[#52a8ff]" />
                  <span>Online Oyuna Hazırlık</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('diagnostics')}
                  className="h-11 px-4 rounded-full text-[#52a8ff] hover:text-white hover:bg-[#0a84ff]/15 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                >
                  <Activity className="w-4 h-4" />
                  <span>FPS & Hz Testleri</span>
                </button>
              </div>
            </div>

            <div className="relative z-10 pt-5 hairline-t grid grid-cols-3 gap-4">
              <div>
                <p className="text-[11px] text-[#98989d]">Seçili Loadout</p>
                <p className="text-2xl font-semibold font-mono text-[#f5f5f7] tabular-nums">
                  {totalSelected}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#98989d]">Kurulum İlerlemesi</p>
                <p className="text-2xl font-semibold font-mono text-[#30d158] tabular-nums">
                  %{progressPct}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#98989d]">Katalog Envanteri</p>
                <p className="text-2xl font-semibold font-mono text-[#f5f5f7] tabular-nums">
                  {totalItems}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Workstation Arena Photo + Live Mascot Companion */}
          <div className="lg:col-span-5 relative rounded-[22px] overflow-hidden kp-panel min-h-[300px] flex flex-col justify-between p-6">
            {keynoteImgOk ? (
              <img
                src={keynoteHeroImg}
                alt="Oyuncu iş istasyonu ekran ve kasa kurulumu"
                referrerPolicy="no-referrer"
                onError={() => setKeynoteImgOk(false)}
                className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none select-none"
              />
            ) : (
              <div
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(10,132,255,0.28),transparent_65%)]"
                aria-hidden="true"
              />
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/30 pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#52a8ff]">Arena Komuta Merkezi</span>
              <button
                type="button"
                onClick={onOpenAddModal}
                className="h-8 px-3.5 rounded-full bg-black/70 hover:bg-black hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1 whitespace-nowrap apple-press"
              >
                <Plus className="w-3.5 h-3.5 text-[#52a8ff]" />
                Özel Ekle
              </button>
            </div>

            <div className="relative z-10 flex flex-col gap-4 mt-auto pt-12">
              <InlineMascotPeek
                mascot="mina"
                game="Valorant · CS2 · Cyberpunk"
                quote="Loadout hazır! DirectX, NVIDIA sürücüleri ve 1:1 fare ayarıyla hemen maça gir."
                enabled={mascotEnabled}
              />
              <button
                type="button"
                onClick={() => onNavigate('apps')}
                className="w-full h-10 px-4 rounded-xl bg-black/80 hover:bg-[#0a84ff] hairline text-xs font-semibold text-[#f5f5f7] flex items-center justify-between apple-press"
              >
                <span>Oyun Başlatıcıları ve Lisanslı Araçlar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* 4-Tile Arena Hardware & Gaming Matrix */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Gamepad2,
              title: 'Oyun Mağazaları',
              detail: 'Steam, Riot, Battle.net, EA, Ubisoft ve Discord tek listede.',
              target: 'apps' as NavSection,
            },
            {
              icon: HardDrive,
              title: 'GPU & DirectX',
              detail: 'NVIDIA, AMD, Visual C++ ve DirectX çalışma zamanı paketleri.',
              target: 'drivers' as NavSection,
            },
            {
              icon: Gamepad2,
              title: 'Online Oyuna Hazırlık',
              detail: 'Canlı ping, 1:1 RAW fare ivmesi, ekran Hz ve tek tıkla maça hazırlama.',
              target: 'performance' as NavSection,
            },
            {
              icon: Activity,
              title: 'Hz & Polling Testi',
              detail: '1000 Hz mouse yoklama, monitör tazeleme hızı ve ölü piksel taraması.',
              target: 'diagnostics' as NavSection,
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.title}
                type="button"
                onClick={() => onNavigate(tile.target)}
                className="group p-5 rounded-[20px] kp-panel kp-surface-hover text-left flex flex-col justify-between gap-4 apple-press"
              >
                <div className="space-y-3">
                  <span className="w-10 h-10 rounded-xl bg-[#0a84ff]/15 text-[#52a8ff] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-[#f5f5f7]">{tile.title}</h2>
                    <p className="text-xs leading-relaxed text-[#98989d]">{tile.detail}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#52a8ff]">
                  Aç
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                </span>
              </button>
            );
          })}
        </section>

        {/* Bottom Hardware Architecture Banner */}
        <section className="relative rounded-[24px] overflow-hidden kp-panel p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {archImgOk && (
            <img
              src={archVisualImg}
              alt="Sistem donanım mimarisi"
              referrerPolicy="no-referrer"
              onError={() => setArchImgOk(false)}
              className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none select-none"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-r from-black via-black/90 to-black/60 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-2 max-w-xl">
            <h2 className="text-xl sm:text-2xl font-semibold text-[#f5f5f7]">
              Donanım sağlığı, son format tarihi ve ağ gecikmesi
            </h2>
            <p className="text-xs sm:text-sm text-[#98989d]">
              Anakart, UEFI/Secure Boot, RAM frekansı ve disk ömrünü canlı kontrol edin veya ayarlarınızı JSON olarak saklayın.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('system')}
              className="h-10 px-5 rounded-full kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Cpu className="w-3.5 h-3.5" />
              Sistem Özellikleri
            </button>
            <button
              type="button"
              onClick={() => onNavigate('cleaner')}
              className="h-10 px-4 rounded-full bg-[#14171f]/90 hover:bg-[#1e2330] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#52a8ff]" />
              Temizlik & DNS
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              className="h-10 px-4 rounded-full bg-[#14171f]/90 hover:bg-[#1e2330] hairline text-xs font-medium text-[#98989d] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <Download className="w-3.5 h-3.5" />
              Yedekle
            </button>
          </div>
        </section>
      </div>
    );
  }

  /* ============================================================================
     2. OFİS & KURUMSAL (OFFICE) — Executive Minimalist Document & Ledger
     ============================================================================ */
  if (usageMode === 'office') {
    const ringRadius = 42;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringOffset = ringCirc * (1 - progressPct / 100);

    return (
      <div className="space-y-10 pb-8 animate-view-enter">
        {hiddenBackupInput}

        {/* Clean Left-Aligned Executive Brief (zero anime / zero neon) */}
        <section className="rounded-[24px] kp-panel p-8 sm:p-11 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <p className="text-xs font-medium text-[#7aa7f9]">{modeDef.heroKicker}</p>
            <h1 className="text-3xl sm:text-[44px] font-semibold leading-[1.08] tracking-[-0.025em] text-[#f5f5f7]">
              {modeDef.heroTitle}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#98989d]">{modeDef.heroSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenScript}
              className="h-11 px-6 rounded-full kp-mode-cta text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
            >
              <span className="tabular-nums">
                {modeDef.primaryCtaLabel}
                {totalSelected > 0 ? ` (${totalSelected})` : ''}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('checklist')}
              className="h-11 px-5 rounded-full bg-[#151b26] hover:bg-[#1d2534] hairline text-[#f5f5f7] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
            >
              <ListChecks className="w-4 h-4 text-[#7aa7f9]" />
              Kontrol Listesi
            </button>
          </div>
        </section>

        {/* Minimalist 3-Column Horizontal Ledger Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] py-2 hairline-b pb-8">
          <div className="py-3 md:py-0 md:pr-8 space-y-1">
            <p className="text-xs text-[#98989d]">Kurumsal Paket</p>
            <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">{totalSelected}</p>
            <p className="text-xs text-[#636366] tabular-nums">
              {selectedItemCount} yazılım · {selectedTweakCount} sistem ayarı
            </p>
          </div>
          <div className="py-3 md:py-0 md:px-8 space-y-1">
            <p className="text-xs text-[#98989d]">İş İstasyonu Hazırlığı</p>
            <p className="text-3xl font-semibold text-[#30d158] tabular-nums">%{progressPct}</p>
            <p className="text-xs text-[#636366] tabular-nums">
              {installedCount} / {totalItems} bileşen doğrulandı
            </p>
          </div>
          <div className="py-3 md:py-0 md:pl-8 space-y-1">
            <p className="text-xs text-[#98989d]">Doğrulanmış Katalog</p>
            <p className="text-3xl font-semibold text-[#f5f5f7] tabular-nums">{totalItems}</p>
            <p className="text-xs text-[#636366]">
              Microsoft 365, Acrobat, Teams ve açık kaynaklar
            </p>
          </div>
        </section>

        {/* 2-Column Executive Workbench */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-[24px] kp-panel overflow-hidden flex flex-col">
            <div className="px-7 py-5 hairline-b flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#f5f5f7]">
                Öncelikli İş İstasyonu Akışları
              </h2>
              <button
                type="button"
                onClick={onOpenAddModal}
                className="text-xs font-medium text-[#7aa7f9] hover:text-white inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Kurumsal Uygulama Ekle
              </button>
            </div>

            <div className="divide-y divide-white/[0.07] flex-1">
              {[
                {
                  num: '01.',
                  title: 'Lisanslı Ofis ve İletişim Yazılımları',
                  detail: 'Microsoft 365, Adobe Acrobat, Teams, Zoom, Slack, 1Password ve WinRAR.',
                  target: 'apps' as NavSection,
                },
                {
                  num: '02.',
                  title: 'Kurulum ve Güvenlik Kontrol Listesi',
                  detail: 'BitLocker, Windows Update, gizlilik ve hesap kurulumunu doğrulayın.',
                  target: 'checklist' as NavSection,
                },
                {
                  num: '03.',
                  title: 'Sistem Kimliği, Lisans ve Son Format Tarihi',
                  detail: 'Windows aktivasyon durumu, TPM 2.0, Secure Boot ve donanım envanteri.',
                  target: 'system' as NavSection,
                },
                {
                  num: '04.',
                  title: 'Sessiz Güncelleme & Bakım',
                  detail: 'Tüm iş yazılımlarını arka planda tek komutta güncel tutun.',
                  target: 'updates' as NavSection,
                },
              ].map((row) => (
                <button
                  key={row.num}
                  type="button"
                  onClick={() => onNavigate(row.target)}
                  className="group w-full px-7 py-4.5 text-left hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <span className="text-xs font-mono text-[#7aa7f9] pt-0.5 tabular-nums shrink-0">
                      {row.num}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[#f5f5f7]">{row.title}</p>
                      <p className="text-xs text-[#98989d] truncate">{row.detail}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-[#7aa7f9] transition-transform group-hover:translate-x-0.5 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[24px] kp-panel p-7 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="#4c8bf5"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span className="absolute text-lg font-semibold font-mono text-[#f5f5f7] tabular-nums">
                  %{progressPct}
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[#f5f5f7]">Dağıtım & Yedek</h3>
                <p className="text-xs leading-relaxed text-[#98989d]">
                  Ofis bilgisayarlarınız için standart kurulum listesini JSON olarak saklayın.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 hairline-t">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="h-10 px-4 rounded-xl bg-[#151b26] hover:bg-[#1d2534] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center justify-center gap-1.5 apple-press"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON Dışa Aktar
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl bg-[#151b26] hover:bg-[#1d2534] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center justify-center gap-1.5 apple-press"
                >
                  <Upload className="w-3.5 h-3.5" />
                  İçe Aktar
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full h-10 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-[#98989d] hover:text-white inline-flex items-center justify-center gap-1.5 apple-press"
              >
                <Sliders className="w-3.5 h-3.5" />
                Çalışma Modu ve Profil Ayarları
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  /* ============================================================================
     3. EV & GÜNLÜK (HOME) — Cozy Soft Pebble Hub & Jargon-Free Actions
     ============================================================================ */
  if (usageMode === 'home') {
    return (
      <div className="space-y-10 pb-8 animate-view-enter">
        {hiddenBackupInput}

        {/* Warm Welcoming Spotlight Card */}
        <section className="relative rounded-[36px] overflow-hidden kp-panel p-8 sm:p-12 text-center space-y-6">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 75% 55% at 50% 0%, rgba(168, 85, 247, 0.2), transparent 72%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-2xl mx-auto space-y-4">
            <p className="text-xs font-medium text-[#c084fc]">{modeDef.heroKicker}</p>
            <h1 className="text-3xl sm:text-[46px] font-semibold leading-[1.08] tracking-[-0.025em] text-[#f5f5f7]">
              {modeDef.heroTitle}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#98989d]">{modeDef.heroSubtitle}</p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenScript}
                className="h-12 px-7 rounded-full kp-mode-cta text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
              >
                <span className="tabular-nums">
                  {modeDef.primaryCtaLabel}
                  {totalSelected > 0 ? ` (${totalSelected})` : ''}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('apps')}
                className="h-12 px-6 rounded-full bg-[#1e1926] hover:bg-[#2a2236] hairline text-[#f5f5f7] text-sm font-medium whitespace-nowrap apple-press"
              >
                Uygulamalara Göz At
              </button>
            </div>
          </div>

          <div className="relative z-10 max-w-md mx-auto pt-2 flex justify-center">
            <InlineMascotPeek
              mascot="lina"
              game="Ev & Medya Keyfi"
              quote="Hoş geldin! Tarayıcını, müzik çalarını ve reklam engelleyicini tek dokunuşla hazırlayalım."
              enabled={mascotEnabled}
            />
          </div>
        </section>

        {/* Friendly Conversational 3-Card Hub */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4 px-1">
            <h2 className="text-xl font-semibold text-[#f5f5f7]">Bugün Ne Yapmak İstersin?</h2>
            <span className="text-xs text-[#98989d] tabular-nums">
              %{progressPct} kurulum tamamlandı
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: CheckCircle2,
                title: 'Günlük Programları Kur',
                desc: 'Chrome, Spotify, VLC, Telegram ve PDF okuyucuyu reklamsız orijinal siteden yükle.',
                cta: 'Programları Seç',
                target: 'apps' as NavSection,
              },
              {
                icon: ShieldCheck,
                title: 'Reklamları Engelle ve Temizle',
                desc: 'AdGuard DNS ile rahatsız edici reklamları azalt, gereksiz geçici dosyaları temizle.',
                cta: 'Temizlik & DNS',
                target: 'cleaner' as NavSection,
              },
              {
                icon: RefreshCw,
                title: 'Her Şeyi Güncel Tut',
                desc: 'Kurulu programlarının yeni sürümlerini tek dokunuşla kontrol edip yükselt.',
                cta: 'Güncellemelere Git',
                target: 'updates' as NavSection,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className="group p-7 rounded-[32px] kp-panel kp-surface-hover text-left flex flex-col justify-between gap-5 apple-press"
                >
                  <div className="space-y-3">
                    <span className="w-11 h-11 rounded-2xl bg-[#a855f7]/18 text-[#c084fc] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="text-lg font-semibold text-[#f5f5f7]">{card.title}</h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#98989d]">{card.desc}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c084fc]">
                    {card.cta}
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Simple Progress & Backup Bar */}
        <section className="p-6 sm:p-7 rounded-[30px] kp-panel flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#f5f5f7] tabular-nums">
              {installedCount} / {totalItems} uygulama hazır · {totalSelected} öğe kurulum paketinde
            </p>
            <p className="text-xs text-[#98989d]">
              Seçimlerinizi yedekleyebilir veya dilediğiniz zaman Ayarlar’dan modu değiştirebilirsiniz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportBackup}
              className="h-10 px-4 rounded-full bg-[#1e1926] hover:bg-[#2a2236] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
            >
              <Download className="w-3.5 h-3.5" />
              Yedeği Kaydet
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-full bg-[#1e1926] hover:bg-[#2a2236] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
            >
              <Upload className="w-3.5 h-3.5" />
              Yükle
            </button>
          </div>
        </section>
      </div>
    );
  }

  /* ============================================================================
     4. GELİŞTİRİCİ & STÜDYO (PRO) — Precision Engineering Workbench
     ============================================================================ */
  return (
    <div className="space-y-7 pb-8 animate-view-enter">
      {hiddenBackupInput}

      {/* Compact Precision Command Header */}
      <section className="p-6 sm:p-8 rounded-[16px] kp-panel flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono text-[#fbbf24]">{modeDef.heroKicker}</p>
          <h1 className="text-2xl sm:text-[38px] font-semibold leading-[1.1] tracking-[-0.025em] text-[#f5f5f7]">
            {modeDef.heroTitle}
          </h1>
          <p className="text-sm text-[#98989d]">{modeDef.heroSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenScript}
            className="h-10 px-5 rounded-[12px] kp-mode-cta text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {modeDef.primaryCtaLabel} ({totalSelected})
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="h-10 px-4 rounded-[12px] bg-[#16181d] hover:bg-[#1e2128] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Plus className="w-3.5 h-3.5 text-[#fbbf24]" />
            Özel Paket
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-10 px-3.5 rounded-[12px] bg-[#16181d] hover:bg-[#1e2128] hairline text-xs font-medium text-[#98989d] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Sliders className="w-3.5 h-3.5" />
            Ayarlar
          </button>
        </div>
      </section>

      {/* Dense 3-Column Studio Metrics Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-[14px] kp-panel flex items-center justify-between">
          <div>
            <p className="text-xs text-[#98989d]">Kurulum Kuyruğu</p>
            <p className="text-2xl font-semibold font-mono text-[#f5f5f7] tabular-nums">
              {totalSelected}
            </p>
          </div>
          <p className="text-xs font-mono text-[#636366] tabular-nums text-right">
            {selectedItemCount} pkg
            <br />
            {selectedTweakCount} cfg
          </p>
        </div>

        <div className="p-5 rounded-[14px] kp-panel flex items-center justify-between">
          <div>
            <p className="text-xs text-[#98989d]">Tamamlama Oranı</p>
            <p className="text-2xl font-semibold font-mono text-[#fbbf24] tabular-nums">
              %{progressPct}
            </p>
          </div>
          <p className="text-xs font-mono text-[#636366] tabular-nums text-right">
            {installedCount} / {totalItems}
            <br />
            doğrulandı
          </p>
        </div>

        <div className="p-5 rounded-[14px] kp-panel flex items-center justify-between">
          <div>
            <p className="text-xs text-[#98989d]">Katalog & Özel</p>
            <p className="text-2xl font-semibold font-mono text-[#f5f5f7] tabular-nums">
              {totalItems}
            </p>
          </div>
          <p className="text-xs font-mono text-[#636366] tabular-nums text-right">
            {customCount} özel öğe
            <br />
            Winget hazır
          </p>
        </div>
      </section>

      {/* Split Studio Engineering Deck */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <button
          type="button"
          onClick={() => onNavigate('drivers')}
          className="lg:col-span-5 group relative rounded-[16px] overflow-hidden kp-panel text-left min-h-[280px] flex flex-col justify-end p-7 apple-press"
        >
          {obsidianImgOk ? (
            <img
              src={heroObsidianImg}
              alt="Anodize alüminyum soğutma kanalları"
              referrerPolicy="no-referrer"
              onError={() => setObsidianImgOk(false)}
              className="absolute inset-0 w-full h-full object-cover opacity-80 transition-transform duration-500 ease-out group-hover:scale-[1.03] pointer-events-none select-none"
            />
          ) : (
            <div
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.2),transparent_65%)]"
              aria-hidden="true"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black/20 pointer-events-none"
            aria-hidden="true"
          />
          <div className="relative z-10 space-y-2">
            <p className="text-xs font-mono text-[#fbbf24]">01. Sürücü & SDK Altyapısı</p>
            <h2 className="text-xl font-semibold text-[#f5f5f7]">
              Çalışma zamanları, derleyiciler ve GPU sürücüleri
            </h2>
            <p className="text-xs text-[#98989d] leading-relaxed">
              Visual C++, .NET Desktop Runtime, Docker ve NVIDIA/AMD sürücülerini doğrulayın.
            </p>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24] pt-1">
              Sürücü Kataloğunu Aç
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </div>
        </button>

        <div className="lg:col-span-7 rounded-[16px] kp-panel overflow-hidden flex flex-col justify-between">
          <div className="divide-y divide-white/[0.07]">
            {[
              {
                idx: '01.',
                icon: Terminal,
                title: 'IDE, Konteyner ve Tasarım Araçları',
                desc: 'VS Code, JetBrains Toolbox, Docker, Git, Node.js, Adobe CC ve Figma.',
                target: 'apps' as NavSection,
              },
              {
                idx: '02.',
                icon: Cpu,
                title: 'Sistem Mimarisi, BIOS & Son Format Tarihi',
                desc: 'UEFI/Secure Boot, TPM 2.0, RAM MHz, Windows sürüm numarası ve disk durumu.',
                target: 'system' as NavSection,
              },
              {
                idx: '03.',
                icon: Wrench,
                title: 'Sürücü Yedekleme & Olay Günlükleri',
                desc: 'DISM sürücü yedekleme, pil raporu ve Windows sistem hata kayıtları.',
                target: 'maintenance' as NavSection,
              },
              {
                idx: '04.',
                icon: Activity,
                title: 'Donanım Doğrulama ve Benchmark',
                desc: 'GPU FPS testi, CPU çok çekirdek kararlılık ve bellek/disk testleri.',
                target: 'diagnostics' as NavSection,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.idx}
                  type="button"
                  onClick={() => onNavigate(item.target)}
                  className="group w-full px-6 py-4 text-left hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className="text-xs font-mono text-[#fbbf24] pt-0.5 tabular-nums shrink-0">
                      {item.idx}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-[#98989d]" />
                        {item.title}
                      </p>
                      <p className="text-xs text-[#98989d] truncate">{item.desc}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-[#fbbf24] shrink-0" />
                </button>
              );
            })}
          </div>

          <div className="px-6 py-4 hairline-t bg-black/40 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-[#636366]">Yapılandırma Yedeği</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="h-8 px-3.5 rounded-[10px] bg-[#16181d] hover:bg-[#1e2128] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
              >
                <Download className="w-3.5 h-3.5" />
                Dışa Aktar
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3.5 rounded-[10px] bg-[#16181d] hover:bg-[#1e2128] hairline text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
              >
                <Upload className="w-3.5 h-3.5" />
                İçe Aktar
              </button>
              <button
                type="button"
                onClick={onResetDefaults}
                className="h-8 px-3 rounded-[10px] text-xs font-medium text-[#98989d] hover:text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Sıfırla
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
