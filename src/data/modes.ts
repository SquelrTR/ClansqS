import type { NavSection, UsageMode } from '../types';

export const USAGE_MODE_STORAGE_KEY = 'kurulum-pro:usage-mode:v1';
export const WIZARD_COMPLETED_STORAGE_KEY = 'kurulum-pro:setup-wizard-done:v1';
export const START_SECTION_STORAGE_KEY = 'kurulum-pro:start-section:v1';
export const UI_STYLE_STORAGE_KEY = 'kurulum-pro:ui-style:v1';

export type UiDensity = 'comfortable' | 'compact';

export interface UiCustomization {
  density: UiDensity;
  showQuickTips: boolean;
  startSection: NavSection;
}

export interface UsageModeDefinition {
  id: UsageMode;
  label: string;
  shortName: string;
  tagline: string;
  description: string;
  presetId: string;
  defaultDnsId: string | null;
  defaultMascot: boolean;
  defaultStartSection: NavSection;
  accentHex: string;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaLabel: string;
  featuredNavIds: NavSection[];
  highlights: {
    title: string;
    detail: string;
    target: NavSection;
  }[];
}

export const USAGE_MODES: Record<UsageMode, UsageModeDefinition> = {
  gamer: {
    id: 'gamer',
    label: 'Oyuncu (Arena)',
    shortName: 'Oyuncu',
    tagline: 'Yüksek FPS, sıfır input lag, oyun mağazaları ve anime maskotlar.',
    description:
      'Steam, Riot, Epic, GPU/Chipset sürücüleri, DirectX, fare ivmesi kapatma, ICMP ping testi ve oyuncu donanım testleri ön planda.',
    presetId: 'preset-gamer',
    defaultDnsId: 'dns-cloudflare',
    defaultMascot: true,
    defaultStartSection: 'overview',
    accentHex: '#0a84ff',
    heroKicker: 'Oyuncu İstasyonu · Esports & Düşük Gecikme Modu',
    heroTitle: 'Tam güç arena. İlk maçtan maksimum FPS.',
    heroSubtitle:
      'Steam, Riot Client, NVIDIA/AMD sürücüleri, DirectX, 1:1 fare hassasiyeti ve oyun performans ayarlarını tek pakette kurun.',
    primaryCtaLabel: 'Oyuncu Paketini Kur',
    featuredNavIds: ['apps', 'drivers', 'performance', 'diagnostics', 'cleaner'],
    highlights: [
      {
        title: 'Oyun İstemcileri ve Araçları',
        detail: 'Steam, Riot, Battle.net, EA, Ubisoft, Process Lasso ve CapFrameX.',
        target: 'apps',
      },
      {
        title: 'Oyun & Performans Merkezi',
        detail: 'Nihai güç planı, HAGS, Oyun Modu, fare ivmesi ve ping testi.',
        target: 'performance',
      },
      {
        title: 'Monitör Hz & Mouse Testi',
        detail: '1000 Hz fare polling, ölü piksel, GPU FPS ve klavye NKRO.',
        target: 'diagnostics',
      },
    ],
  },
  office: {
    id: 'office',
    label: 'Ofis & Kurumsal',
    shortName: 'Ofis',
    tagline: 'Sade, dikkat dağıtmayan çalışma alanı ve lisanslı ofis araçları.',
    description:
      'Microsoft 365, Acrobat Reader, Teams, Zoom, 1Password, sessiz arka plan ayarları ve oyun bildirimlerinden arındırılmış profesyonel arayüz.',
    presetId: 'preset-office',
    defaultDnsId: 'dns-quad9',
    defaultMascot: false,
    defaultStartSection: 'overview',
    accentHex: '#5e9eff',
    heroKicker: 'Kurumsal Çalışma Alanı · Odaklı & Güvenli Mod',
    heroTitle: 'Sessiz verimlilik. Düzenli iş istasyonu.',
    heroSubtitle:
      'Microsoft 365, Adobe Acrobat, Teams, Zoom, WinRAR ve gizlilik ayarlarını tek akışla hazırlayıp güvenli çalışmaya başlayın.',
    primaryCtaLabel: 'Ofis Paketini Kur',
    featuredNavIds: ['apps', 'checklist', 'system', 'maintenance', 'updates'],
    highlights: [
      {
        title: 'Lisanslı Ofis ve İletişim',
        detail: 'Microsoft 365, Acrobat Reader, Teams, Zoom, Notion ve 1Password.',
        target: 'apps',
      },
      {
        title: 'Kurulum Kontrol Listesi',
        detail: 'Windows Update, güvenlik ve yedekleme adımlarını doğrulayın.',
        target: 'checklist',
      },
      {
        title: 'Uygulama & Sistem Güncelleyici',
        detail: 'Tüm şirket yazılımlarını sessizce güncel tutun.',
        target: 'updates',
      },
    ],
  },
  home: {
    id: 'home',
    label: 'Ev & Günlük',
    shortName: 'Ev',
    tagline: 'Ferah, anlaşılır günlük kullanım, müzik/video ve reklam koruması.',
    description:
      'Chrome, VLC, Spotify, Telegram, Malwarebytes ve AdGuard reklam engelleyici DNS ile yormayan, sade günlük bilgisayar deneyimi.',
    presetId: 'preset-home',
    defaultDnsId: 'dns-adguard',
    defaultMascot: true,
    defaultStartSection: 'overview',
    accentHex: '#a855f7',
    heroKicker: 'Ev & Günlük Kullanım · Sade & Hızlı Mod',
    heroTitle: 'Zahmetsiz kurulum. Herkes için ferah deneyim.',
    heroSubtitle:
      'Tarayıcı, medya oynatıcı, arşiv açıcı, reklam engelleyici DNS ve temel temizlik araçlarını karmaşasız biçimde hazırlayın.',
    primaryCtaLabel: 'Ev Paketini Kur',
    featuredNavIds: ['apps', 'cleaner', 'updates', 'system', 'checklist'],
    highlights: [
      {
        title: 'Günlük Temel Uygulamalar',
        detail: 'Chrome, VLC, Spotify, Telegram, 7-Zip ve Malwarebytes koruması.',
        target: 'apps',
      },
      {
        title: 'Temizlik & Reklamsız DNS',
        detail: 'AdGuard DNS ile reklamları engelleyin, disk önbelleğini temizleyin.',
        target: 'cleaner',
      },
      {
        title: 'Otomatik Güncellemeler',
        detail: 'Programlarınızı tek tuşla en yeni sürüme yükseltin.',
        target: 'updates',
      },
    ],
  },
  pro: {
    id: 'pro',
    label: 'Geliştirici & Stüdyo',
    shortName: 'Stüdyo',
    tagline: 'Kodlama, tasarım ve donanım mühendisliği odaklı teknik görünüm.',
    description:
      'VS Code, JetBrains, Docker, Git, Node.js, Python, Adobe CC, Figma ve ayrıntılı donanım/sistem mimarisi odaklı arayüz.',
    presetId: 'preset-dev',
    defaultDnsId: 'dns-cloudflare',
    defaultMascot: false,
    defaultStartSection: 'overview',
    accentHex: '#f59e0b',
    heroKicker: 'Geliştirici & Yaratıcı Stüdyo · Pro Workstation',
    heroTitle: 'Tam kontrol. Sıfırdan üretim ortamı.',
    heroSubtitle:
      'IDE’ler, konteyner altyapısı, Adobe Creative Cloud, Figma ve tam donanım doğrulaması tek mühendislik merkezinde.',
    primaryCtaLabel: 'Stüdyo Paketini Kur',
    featuredNavIds: ['apps', 'system', 'drivers', 'diagnostics', 'maintenance'],
    highlights: [
      {
        title: 'Geliştirme & Tasarım Araçları',
        detail: 'VS Code, JetBrains Toolbox, Docker, Git, Adobe CC ve Figma.',
        target: 'apps',
      },
      {
        title: 'Ayrıntılı Sistem Mimarisi',
        detail: 'BIOS, UEFI/Secure Boot, TPM, RAM frekansı ve disk sağlığı.',
        target: 'system',
      },
      {
        title: 'Donanım & Hata Günlükleri',
        detail: 'Olay günlükleri, sürücü yedekleme ve bellek testleri.',
        target: 'maintenance',
      },
    ],
  },
};

export const USAGE_MODE_LIST: UsageModeDefinition[] = [
  USAGE_MODES.gamer,
  USAGE_MODES.office,
  USAGE_MODES.home,
  USAGE_MODES.pro,
];
