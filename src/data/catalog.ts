import type {
  AppCategory,
  CatalogItem,
  DriverCategory,
  OptimizationTweak,
  PresetPack,
} from '../types';

export const APP_CATEGORIES: AppCategory[] = [
  'Tarayıcı',
  'Yardımcı',
  'İletişim',
  'Medya',
  'Oyun',
  'Geliştirme',
  'Ofis',
];

export const DRIVER_CATEGORIES: DriverCategory[] = [
  'Ekran Kartı',
  'Chipset & Anakart',
  'Ses & Ağ',
  'Çevre Birimleri',
  'Çalışma Zamanı',
];

export const INITIAL_CATALOG: CatalogItem[] = [
  // TARAYICILAR
  {
    id: 'app-chrome',
    name: 'Google Chrome',
    publisher: 'Google',
    kind: 'app',
    category: 'Tarayıcı',
    description: 'Hızlı senkronizasyon ve geniş eklenti ekosistemi sunan web tarayıcısı.',
    officialUrl: 'https://www.google.com/chrome/',
    wingetId: 'Google.Chrome',
    recommended: true,
  },
  {
    id: 'app-brave',
    name: 'Brave Browser',
    publisher: 'Brave Software',
    kind: 'app',
    category: 'Tarayıcı',
    description: 'Dahili reklam ve izleyici engelleyiciye sahip gizlilik odaklı tarayıcı.',
    officialUrl: 'https://brave.com/download/',
    wingetId: 'Brave.Brave',
  },
  {
    id: 'app-firefox',
    name: 'Mozilla Firefox',
    publisher: 'Mozilla',
    kind: 'app',
    category: 'Tarayıcı',
    description: 'Açık kaynaklı, özelleştirilebilir ve bağımsız tarayıcı motoru.',
    officialUrl: 'https://www.mozilla.org/tr/firefox/new/',
    wingetId: 'Mozilla.Firefox',
  },
  {
    id: 'app-zen',
    name: 'Zen Browser',
    publisher: 'Zen Team',
    kind: 'app',
    category: 'Tarayıcı',
    description: 'Dikey sekmeli, minimalist ve odaklı modern Firefox tabanlı tarayıcı.',
    officialUrl: 'https://zen-browser.app/download/',
    wingetId: 'Zen-Team.Zen-Browser',
  },

  // YARDIMCI ARAÇLAR
  {
    id: 'app-7zip',
    name: '7-Zip',
    publisher: 'Igor Pavlov',
    kind: 'app',
    category: 'Yardımcı',
    description: 'Ücretsiz, reklamsız ve yüksek sıkıştırma oranlı arşiv yöneticisi.',
    officialUrl: 'https://www.7-zip.org/download.html',
    wingetId: '7zip.7zip',
    recommended: true,
  },
  {
    id: 'app-everything',
    name: 'Everything',
    publisher: 'voidtools',
    kind: 'app',
    category: 'Yardımcı',
    description: 'Windows dosya ve klasörlerini milisaniyeler içinde indeksleyip bulan arama aracı.',
    officialUrl: 'https://www.voidtools.com/downloads/',
    wingetId: 'voidtools.Everything',
    recommended: true,
  },
  {
    id: 'app-powertoys',
    name: 'Microsoft PowerToys',
    publisher: 'Microsoft',
    kind: 'app',
    category: 'Yardımcı',
    description: 'FancyZones, renk seçici, hızlı başlatıcı ve pencere yönetim araçları.',
    officialUrl: 'https://learn.microsoft.com/en-us/windows/powertoys/install',
    wingetId: 'Microsoft.PowerToys',
    recommended: true,
  },
  {
    id: 'app-wiztree',
    name: 'WizTree',
    publisher: 'Antibody Software',
    kind: 'app',
    category: 'Yardımcı',
    description: 'Diskte en çok yer kaplayan dosya ve klasörleri saniyeler içinde görselleştirir.',
    officialUrl: 'https://diskanalyzer.com/download',
    wingetId: 'AntibodySoftware.WizTree',
    recommended: true,
  },
  {
    id: 'app-hwinfo',
    name: 'HWiNFO64',
    publisher: 'REALiX',
    kind: 'app',
    category: 'Yardımcı',
    description: 'İşlemci, ekran kartı, anakart sensörleri ve sıcaklıklar için ayrıntılı donanım izleme.',
    officialUrl: 'https://www.hwinfo.com/download/',
    wingetId: 'REALiX.HWiNFO',
  },
  {
    id: 'app-bitwarden',
    name: 'Bitwarden',
    publisher: 'Bitwarden Inc.',
    kind: 'app',
    category: 'Yardımcı',
    description: 'Açık kaynaklı, uçtan uca şifreli parola yöneticisi.',
    officialUrl: 'https://bitwarden.com/download/',
    wingetId: 'Bitwarden.Bitwarden',
  },
  {
    id: 'app-rufus',
    name: 'Rufus',
    publisher: 'Pete Batard',
    kind: 'app',
    category: 'Yardımcı',
    description: 'Önyüklenebilir Windows ve Linux USB kurulum diskleri oluşturma aracı.',
    officialUrl: 'https://rufus.ie/tr/',
    wingetId: 'Rufus.Rufus',
  },

  // İLETİŞİM
  {
    id: 'app-discord',
    name: 'Discord',
    publisher: 'Discord Inc.',
    kind: 'app',
    category: 'İletişim',
    description: 'Sesli, görüntülü ve metin tabanlı topluluk iletişim platformu.',
    officialUrl: 'https://discord.com/download',
    wingetId: 'Discord.Discord',
    recommended: true,
  },
  {
    id: 'app-telegram',
    name: 'Telegram Desktop',
    publisher: 'Telegram FZ-LLC',
    kind: 'app',
    category: 'İletişim',
    description: 'Bulut tabanlı, hızlı masaüstü mesajlaşma ve dosya paylaşım uygulaması.',
    officialUrl: 'https://desktop.telegram.org/',
    wingetId: 'Telegram.TelegramDesktop',
  },
  {
    id: 'app-zoom',
    name: 'Zoom Workplace',
    publisher: 'Zoom Video',
    kind: 'app',
    category: 'İletişim',
    description: 'Çevrim içi toplantı, ekran paylaşımı ve video konferans istemcisi.',
    officialUrl: 'https://zoom.us/download',
    wingetId: 'Zoom.Zoom',
  },

  // MEDYA
  {
    id: 'app-vlc',
    name: 'VLC Media Player',
    publisher: 'VideoLAN',
    kind: 'app',
    category: 'Medya',
    description: 'Ek kodek gerektirmeden hemen her video ve ses biçimini oynatan açık kaynak oynatıcı.',
    officialUrl: 'https://www.videolan.org/vlc/',
    wingetId: 'VideoLAN.VLC',
    recommended: true,
  },
  {
    id: 'app-spotify',
    name: 'Spotify',
    publisher: 'Spotify AB',
    kind: 'app',
    category: 'Medya',
    description: 'Müzik ve podcast akışı masaüstü uygulaması.',
    officialUrl: 'https://www.spotify.com/tr-tr/download/',
    wingetId: 'Spotify.Spotify',
  },
  {
    id: 'app-obs',
    name: 'OBS Studio',
    publisher: 'OBS Project',
    kind: 'app',
    category: 'Medya',
    description: 'Ekran kaydı ve canlı yayın için profesyonel açık kaynak yazılım.',
    officialUrl: 'https://obsproject.com/download',
    wingetId: 'OBSProject.OBSStudio',
  },
  {
    id: 'app-gimp',
    name: 'GIMP',
    publisher: 'GNU Project',
    kind: 'app',
    category: 'Medya',
    description: 'Katman ve maske destekli ücretsiz görsel düzenleme aracı.',
    officialUrl: 'https://www.gimp.org/downloads/',
    wingetId: 'GIMP.GIMP',
  },

  // OYUN
  {
    id: 'app-steam',
    name: 'Steam',
    publisher: 'Valve',
    kind: 'app',
    category: 'Oyun',
    description: 'PC oyun mağazası, kütüphane ve topluluk platformu.',
    officialUrl: 'https://store.steampowered.com/about/',
    wingetId: 'Valve.Steam',
    recommended: true,
  },
  {
    id: 'app-epic',
    name: 'Epic Games Launcher',
    publisher: 'Epic Games',
    kind: 'app',
    category: 'Oyun',
    description: 'Epic Games Store oyun kütüphanesi ve Unreal Engine yöneticisi.',
    officialUrl: 'https://store.epicgames.com/tr/download',
    wingetId: 'EpicGames.EpicGamesLauncher',
  },
  {
    id: 'app-gog',
    name: 'GOG Galaxy',
    publisher: 'GOG.com',
    kind: 'app',
    category: 'Oyun',
    description: 'DRM-free oyun kütüphanesi ve birleşik başlatıcı.',
    officialUrl: 'https://www.gog.com/galaxy',
    wingetId: 'GOG.Galaxy',
  },
  {
    id: 'app-msi-ab',
    name: 'MSI Afterburner',
    publisher: 'MSI',
    kind: 'app',
    category: 'Oyun',
    description: 'Ekran kartı hız aşırtma, fan eğrisi ve oyun içi FPS/sıcaklık göstergesi.',
    officialUrl: 'https://www.msi.com/Landing/afterburner/graphics-cards',
    wingetId: 'Guru3D.Afterburner',
  },

  // GELİŞTİRME
  {
    id: 'app-vscode',
    name: 'Visual Studio Code',
    publisher: 'Microsoft',
    kind: 'app',
    category: 'Geliştirme',
    description: 'Genişletilebilir modern kod düzenleyici ve hata ayıklayıcı.',
    officialUrl: 'https://code.visualstudio.com/download',
    wingetId: 'Microsoft.VisualStudioCode',
  },
  {
    id: 'app-git',
    name: 'Git for Windows',
    publisher: 'Git Project',
    kind: 'app',
    category: 'Geliştirme',
    description: 'Sürüm kontrol sistemi ve Git Bash komut satırı aracı.',
    officialUrl: 'https://git-scm.com/download/win',
    wingetId: 'Git.Git',
  },
  {
    id: 'app-nodejs',
    name: 'Node.js LTS',
    publisher: 'OpenJS Foundation',
    kind: 'app',
    category: 'Geliştirme',
    description: 'JavaScript çalışma ortamı ve npm paket yöneticisi.',
    officialUrl: 'https://nodejs.org/en/download',
    wingetId: 'OpenJS.NodeJS.LTS',
  },
  {
    id: 'app-python',
    name: 'Python 3',
    publisher: 'Python Software Foundation',
    kind: 'app',
    category: 'Geliştirme',
    description: 'Betik yazımı, otomasyon ve veri bilimi için Python çalışma zamanı.',
    officialUrl: 'https://www.python.org/downloads/windows/',
    wingetId: 'Python.Python.3.12',
  },
  {
    id: 'app-docker',
    name: 'Docker Desktop',
    publisher: 'Docker Inc.',
    kind: 'app',
    category: 'Geliştirme',
    description: 'Konteyner geliştirme, çalıştırma ve yerel ortam yönetimi.',
    officialUrl: 'https://www.docker.com/products/docker-desktop/',
    wingetId: 'Docker.DockerDesktop',
  },
  {
    id: 'app-terminal',
    name: 'Windows Terminal',
    publisher: 'Microsoft',
    kind: 'app',
    category: 'Geliştirme',
    description: 'PowerShell, CMD ve WSL sekmelerini birleştiren modern terminal.',
    officialUrl: 'https://apps.microsoft.com/detail/9n0dx20hk701',
    wingetId: 'Microsoft.WindowsTerminal',
  },

  // OFİS
  {
    id: 'app-libreoffice',
    name: 'LibreOffice',
    publisher: 'The Document Foundation',
    kind: 'app',
    category: 'Ofis',
    description: 'Ücretsiz ve açık kaynaklı belge, tablo ve sunum ofis paketi.',
    officialUrl: 'https://www.libreoffice.org/download/download-libreoffice/',
    wingetId: 'TheDocumentFoundation.LibreOffice',
  },
  {
    id: 'app-notion',
    name: 'Notion',
    publisher: 'Notion Labs',
    kind: 'app',
    category: 'Ofis',
    description: 'Notlar, dokümanlar ve proje takibi için çalışma alanı.',
    officialUrl: 'https://www.notion.so/desktop',
    wingetId: 'Notion.Notion',
  },
  {
    id: 'app-sumatra',
    name: 'Sumatra PDF',
    publisher: 'Krzysztof Kowalczyk',
    kind: 'app',
    category: 'Ofis',
    description: 'Hafif ve anında açılan PDF, EPUB ve çizgi roman okuyucu.',
    officialUrl: 'https://www.sumatrapdfreader.org/download-free-pdf-viewer',
    wingetId: 'SumatraPDF.SumatraPDF',
  },

  // SÜRÜCÜLER — EKRAN KARTI
  {
    id: 'drv-nvidia-app',
    name: 'NVIDIA App & Game Ready Sürücü',
    publisher: 'NVIDIA',
    kind: 'driver',
    category: 'Ekran Kartı',
    description: 'RTX ve GTX ekran kartları için resmi en güncel sürücü indirme sayfası ve NVIDIA App.',
    officialUrl: 'https://www.nvidia.com/tr-tr/software/nvidia-app/',
    wingetId: 'Nvidia.GeForceExperience',
    versionNote: 'WHQL / Game Ready',
    recommended: true,
  },
  {
    id: 'drv-nvidia-manual',
    name: 'NVIDIA Sürücü Arama',
    publisher: 'NVIDIA',
    kind: 'driver',
    category: 'Ekran Kartı',
    description: 'Model seçerek Game Ready veya Studio sürücüsünü doğrudan indirme portalı.',
    officialUrl: 'https://www.nvidia.com/tr-tr/drivers/',
    versionNote: 'Manuel seçim',
  },
  {
    id: 'drv-amd-adrenalin',
    name: 'AMD Software: Adrenalin Edition',
    publisher: 'AMD',
    kind: 'driver',
    category: 'Ekran Kartı',
    description: 'Radeon ekran kartları için otomatik algılama ve resmi Adrenalin sürücü paketi.',
    officialUrl: 'https://www.amd.com/en/support/download/drivers.html',
    versionNote: 'Otomatik algılama destekli',
    recommended: true,
  },
  {
    id: 'drv-intel-arc',
    name: 'Intel Driver & Support Assistant',
    publisher: 'Intel',
    kind: 'driver',
    category: 'Ekran Kartı',
    description: 'Intel Arc, Iris Xe grafik, Wi-Fi ve Bluetooth sürücülerini otomatik denetler.',
    officialUrl: 'https://www.intel.com/content/www/us/en/support/detect.html',
    versionNote: 'Otomatik tarama',
  },

  // CHIPSET & ANAKART
  {
    id: 'drv-amd-chipset',
    name: 'AMD Ryzen Chipset Sürücüleri',
    publisher: 'AMD',
    kind: 'driver',
    category: 'Chipset & Anakart',
    description: 'AM4 ve AM5 anakartlarda güç yönetimi ve PCIe kararlılığı için resmi yonga seti paketi.',
    officialUrl: 'https://www.amd.com/en/support/download/drivers.html',
    versionNote: 'AM4 / AM5',
    recommended: true,
  },
  {
    id: 'drv-intel-chipset',
    name: 'Intel Yonga Seti Yazılımı (INF)',
    publisher: 'Intel',
    kind: 'driver',
    category: 'Chipset & Anakart',
    description: 'Intel tabanlı anakartların sistem bileşenlerini Windows üzerinde doğru tanımlar.',
    officialUrl: 'https://www.intel.com/content/www/us/en/download-center/home.html',
    versionNote: 'Resmi İndirme Merkezi',
  },
  {
    id: 'drv-asus',
    name: 'ASUS Destek & BIOS Merkezi',
    publisher: 'ASUSTeK',
    kind: 'driver',
    category: 'Chipset & Anakart',
    description: 'ASUS anakart ve dizüstü bilgisayarlar için BIOS, ses ve LAN sürücüleri.',
    officialUrl: 'https://www.asus.com/tr/support/download-center/',
  },
  {
    id: 'drv-msi',
    name: 'MSI Destek & Sürücü Merkezi',
    publisher: 'MSI',
    kind: 'driver',
    category: 'Chipset & Anakart',
    description: 'MSI anakart ve sistemler için resmi sürücü ve BIOS güncellemeleri.',
    officialUrl: 'https://www.msi.com/support/download',
  },
  {
    id: 'drv-gigabyte',
    name: 'Gigabyte İndirme Merkezi',
    publisher: 'Gigabyte',
    kind: 'driver',
    category: 'Chipset & Anakart',
    description: 'Gigabyte / AORUS anakartlar için resmi sürücü, BIOS ve yazılım portalı.',
    officialUrl: 'https://www.gigabyte.com/Support',
  },

  // SES & AĞ
  {
    id: 'drv-realtek-net',
    name: 'Realtek Ethernet / Ağ Sürücüleri',
    publisher: 'Realtek',
    kind: 'driver',
    category: 'Ses & Ağ',
    description: 'PCIe GBE ve 2.5G ağ yongaları için resmi Realtek sürücü indirme sayfası.',
    officialUrl: 'https://www.realtek.com/Download/List?cate_id=584',
    versionNote: 'Win10 / Win11',
  },
  {
    id: 'drv-realtek-audio',
    name: 'Realtek HD Ses Sürücüleri',
    publisher: 'Realtek',
    kind: 'driver',
    category: 'Ses & Ağ',
    description: 'Anakart tümleşik ses yongaları için resmi Realtek ses sürücüleri.',
    officialUrl: 'https://www.realtek.com/Download/List?cate_id=593',
  },

  // ÇEVRE BİRİMLERİ
  {
    id: 'drv-logitech',
    name: 'Logitech G HUB',
    publisher: 'Logitech',
    kind: 'driver',
    category: 'Çevre Birimleri',
    description: 'Logitech oyuncu fare, klavye ve kulaklıklar için DPI ve makro yazılımı.',
    officialUrl: 'https://www.logitechg.com/tr-tr/innovation/g-hub.html',
    wingetId: 'Logitech.GHUB',
  },
  {
    id: 'drv-razer',
    name: 'Razer Synapse',
    publisher: 'Razer',
    kind: 'driver',
    category: 'Çevre Birimleri',
    description: 'Razer çevre birimleri için profil, aydınlatma ve sürücü yönetimi.',
    officialUrl: 'https://www.razer.com/synapse-4',
    wingetId: 'RazerInc.RazerInstaller',
  },
  {
    id: 'drv-steelseries',
    name: 'SteelSeries GG',
    publisher: 'SteelSeries',
    kind: 'driver',
    category: 'Çevre Birimleri',
    description: 'Kulaklık, klavye ve fare ayarları ile Sonar ses mikseri.',
    officialUrl: 'https://steelseries.com/gg',
    wingetId: 'SteelSeries.GG',
  },

  // ÇALIŞMA ZAMANLARI (RUNTIMES)
  {
    id: 'drv-vcredist',
    name: 'Visual C++ 2015–2022 Redistributable',
    publisher: 'Microsoft',
    kind: 'driver',
    category: 'Çalışma Zamanı',
    description: 'Oyunların ve uygulamaların "DLL eksik" hatası vermemesi için zorunlu x64 paketi.',
    officialUrl: 'https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist',
    wingetId: 'Microsoft.VCRedist.2015+.x64',
    recommended: true,
  },
  {
    id: 'drv-dotnet',
    name: '.NET 8 Desktop Runtime',
    publisher: 'Microsoft',
    kind: 'driver',
    category: 'Çalışma Zamanı',
    description: 'Modern Windows masaüstü uygulamaları için resmi .NET çalışma ortamı.',
    officialUrl: 'https://dotnet.microsoft.com/en-us/download/dotnet/8.0',
    wingetId: 'Microsoft.DotNet.DesktopRuntime.8',
    recommended: true,
  },
  {
    id: 'drv-directx',
    name: 'DirectX End-User Runtime',
    publisher: 'Microsoft',
    kind: 'driver',
    category: 'Çalışma Zamanı',
    description: 'Klasik oyunlar için eski DirectX 9/10/11 kütüphanelerini ekler.',
    officialUrl: 'https://www.microsoft.com/en-us/download/details.aspx?id=35',
    wingetId: 'Microsoft.DirectX',
    recommended: true,
  },
];

export const OPTIMIZATION_TWEAKS: OptimizationTweak[] = [
  {
    id: 'twk-temp-clean',
    title: 'Geçici Dosyaları Temizle',
    group: 'Temizlik',
    description: 'Kullanıcı %TEMP%, Windows\\Temp ve Prefetch altındaki gereksiz önbellek dosyalarını kaldırır.',
    impact: 'Disk alanı açar, takılmaları azaltır',
    risk: 'Güvenli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "Geçici dosyalar temizleniyor..." -ForegroundColor Cyan
Remove-Item -Path "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "C:\\Windows\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "C:\\Windows\\Prefetch\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
  },
  {
    id: 'twk-recycle-bin',
    title: 'Geri Dönüşüm Kutusunu Boşalt',
    group: 'Temizlik',
    description: 'Tüm sürücülerdeki Geri Dönüşüm Kutusu içeriğini kalıcı olarak temizler.',
    impact: 'Anında depolama alanı geri kazanır',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "Geri Dönüşüm Kutusu boşaltılıyor..." -ForegroundColor Cyan
Clear-RecycleBin -Force -ErrorAction SilentlyContinue`,
  },
  {
    id: 'twk-update-cache',
    title: 'Windows Update İndirme Önbelleği',
    group: 'Temizlik',
    description: 'Kurulumu tamamlanmış eski güncelleme paketlerini (SoftwareDistribution\\Download) siler.',
    impact: 'Büyük güncellemeler sonrası birkaç GB açabilir',
    risk: 'Güvenli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "Windows Update önbelleği temizleniyor..." -ForegroundColor Cyan
Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
Remove-Item -Path "C:\\Windows\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
Start-Service -Name wuauserv -ErrorAction SilentlyContinue`,
  },
  {
    id: 'twk-dns-flush',
    title: 'DNS Önbelleğini Sıfırla',
    group: 'Temizlik',
    description: 'Eski veya hatalı DNS kayıtlarını temizleyerek ağ çözümlemesini tazeler.',
    impact: 'Bağlantı ve site açılış sorunlarını giderir',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "DNS önbelleği sıfırlanıyor..." -ForegroundColor Cyan
ipconfig /flushdns | Out-Null`,
  },
  {
    id: 'twk-shader-cache',
    title: 'DirectX Gölgelendirici Önbelleği',
    group: 'Temizlik',
    description: 'Bozulmuş veya eski sürücüden kalan DirectX shader önbelleğini temizler.',
    impact: 'Sürücü güncellemesi sonrası takılmaları önler',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "DirectX Shader Cache temizleniyor..." -ForegroundColor Cyan
Remove-Item -Path "$env:LOCALAPPDATA\\D3DSCache\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
  },
  {
    id: 'twk-ultimate-power',
    title: 'Nihai Performans Güç Planı',
    group: 'Performans',
    description: 'Masaüstü sistemler için Windows’un gizli "Ultimate Performance" güç planını etkinleştirir.',
    impact: 'İşlemci uyku gecikmelerini en aza indirir',
    risk: 'Güvenli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "Nihai Performans güç planı etkinleştiriliyor..." -ForegroundColor Cyan
$plan = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
if ($plan -match "([0-9a-fA-F-]{36})") { powercfg -setactive $matches[1] }`,
  },
  {
    id: 'twk-mouse-accel',
    title: 'Fare İvmesini Kapat (1:1 Raw)',
    group: 'Performans',
    description: '"İşaretçi hassasiyetini artır" ayarını devre dışı bırakarak tutarlı imleç hareketi sağlar.',
    impact: 'Oyunlarda ve tasarımda birebir hassasiyet',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "Fare ivmesi kapatılıyor..." -ForegroundColor Cyan
Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"
Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"
Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "0"`,
  },
  {
    id: 'twk-hiber-off',
    title: 'Hazırda Bekletme (Hiberfil) Kapat',
    group: 'Performans',
    description: 'RAM boyutuna eşit yer kaplayan hiberfil.sys dosyasını kaldırır (masaüstü PC için idealdir).',
    impact: 'SSD üzerinde 8–32 GB arası alan açar',
    risk: 'Dikkatli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "Hiberfil kapatılıyor..." -ForegroundColor Cyan
powercfg -h off`,
  },
  {
    id: 'twk-telemetry',
    title: 'Telemetri ve Reklam Kimliğini Azalt',
    group: 'Gizlilik',
    description: 'Windows reklam kimliği takibini ve isteğe bağlı tanılama verisi gönderimini kapatır.',
    impact: 'Arka plan veri paylaşımını azaltır',
    risk: 'Güvenli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "Reklam kimliği ve telemetri sınırlandırılıyor..." -ForegroundColor Cyan
New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" -Force | Out-Null
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" -Name "Enabled" -Type DWord -Value 0
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection" -Name "AllowTelemetry" -Type DWord -Value 1 -ErrorAction SilentlyContinue`,
  },
  {
    id: 'twk-bing-search',
    title: 'Başlat Menüsünde Web Aramasını Kapat',
    group: 'Gizlilik',
    description: 'Başlat menüsüne yazınca yalnızca yerel dosya ve uygulamaların listelenmesini sağlar.',
    impact: 'Başlat menüsü araması belirgin hızlanır',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "Başlat menüsü web araması kapatılıyor..." -ForegroundColor Cyan
New-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Force | Out-Null
Set-ItemProperty -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Name "DisableSearchBoxSuggestions" -Type DWord -Value 1`,
  },
  {
    id: 'twk-file-ext',
    title: 'Dosya Uzantılarını ve Gizli Dosyaları Göster',
    group: 'Sistem',
    description: 'Dosya Gezgini’nde .exe, .dll, .zip gibi uzantıları ve gizli sistem öğelerini görünür kılar.',
    impact: 'Güvenlik ve dosya yönetimi kolaylaşır',
    risk: 'Güvenli',
    requiresAdmin: false,
    powershellCommand: `Write-Host "Dosya uzantıları görünür yapılıyor..." -ForegroundColor Cyan
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" -Name "HideFileExt" -Type DWord -Value 0
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" -Name "Hidden" -Type DWord -Value 1`,
  },
  {
    id: 'twk-sfc-scan',
    title: 'Sistem Dosyası Bütünlüğü (SFC)',
    group: 'Sistem',
    description: 'Windows çekirdek dosyalarını tarar ve bozuk sistem bileşenlerini resmi kaynaktan onarır.',
    impact: 'Mavi ekran ve DLL hatalarını azaltır',
    risk: 'Güvenli',
    requiresAdmin: true,
    powershellCommand: `Write-Host "SFC sistem taraması başlatılıyor..." -ForegroundColor Cyan
sfc /scannow`,
  },
];

export const PRESET_PACKS: PresetPack[] = [
  {
    id: 'preset-essential',
    title: 'Temel Kurulum',
    subtitle: 'Her format sonrası ilk ihtiyaç duyulan hafif ve güvenli çekirdek paket.',
    itemIds: [
      'app-chrome',
      'app-7zip',
      'app-everything',
      'app-vlc',
      'app-wiztree',
      'drv-vcredist',
      'drv-dotnet',
      'drv-directx',
    ],
    tweakIds: ['twk-temp-clean', 'twk-file-ext', 'twk-bing-search', 'twk-dns-flush'],
  },
  {
    id: 'preset-gamer',
    title: 'Oyuncu Sistemi',
    subtitle: 'Ekran kartı sürücüleri, çalışma zamanları, oyun başlatıcıları ve düşük gecikme ayarları.',
    itemIds: [
      'app-brave',
      'app-7zip',
      'app-discord',
      'app-steam',
      'app-epic',
      'app-msi-ab',
      'app-hwinfo',
      'drv-nvidia-app',
      'drv-amd-chipset',
      'drv-vcredist',
      'drv-dotnet',
      'drv-directx',
    ],
    tweakIds: [
      'twk-temp-clean',
      'twk-shader-cache',
      'twk-ultimate-power',
      'twk-mouse-accel',
      'twk-bing-search',
      'twk-file-ext',
    ],
  },
  {
    id: 'preset-dev',
    title: 'Geliştirici İstasyonu',
    subtitle: 'VS Code, Git, Node.js, Python, Docker, PowerToys ve temiz sistem yapılandırması.',
    itemIds: [
      'app-chrome',
      'app-7zip',
      'app-everything',
      'app-powertoys',
      'app-vscode',
      'app-git',
      'app-nodejs',
      'app-python',
      'app-docker',
      'app-terminal',
      'app-bitwarden',
      'drv-dotnet',
      'drv-vcredist',
    ],
    tweakIds: ['twk-temp-clean', 'twk-file-ext', 'twk-bing-search', 'twk-telemetry', 'twk-dns-flush'],
  },
  {
    id: 'preset-office',
    title: 'Ofis ve Üretkenlik',
    subtitle: 'Belgeler, toplantılar, PDF okuyucu, parola kasası ve sessiz günlük ayarlar.',
    itemIds: [
      'app-chrome',
      'app-7zip',
      'app-everything',
      'app-libreoffice',
      'app-notion',
      'app-sumatra',
      'app-zoom',
      'app-bitwarden',
      'app-powertoys',
      'drv-dotnet',
    ],
    tweakIds: ['twk-temp-clean', 'twk-file-ext', 'twk-bing-search', 'twk-telemetry'],
  },
];

export const CORE_DRIVER_IDS = ['drv-vcredist', 'drv-dotnet', 'drv-directx'];

export const DEFAULT_CHECKLIST: import('../types').ChecklistItem[] = [
  {
    id: 'chk-bios-xmp',
    group: 'BIOS & Donanım',
    title: 'BIOS’ta XMP / EXPO profilini aç',
    detail: 'RAM belleklerinizin varsayılan düşük hız yerine tam etiket frekansında çalışmasını sağlar.',
  },
  {
    id: 'chk-rebar',
    group: 'BIOS & Donanım',
    title: 'Resizable BAR / Smart Access Memory kontrolü',
    detail: 'Desteklenen GPU ve işlemcilerde bellek erişimini iyileştirerek oyun performansını artırır.',
  },
  {
    id: 'chk-win-update',
    group: 'Windows Kurulum',
    title: 'Tüm Windows güncellemelerini tamamla',
    detail: 'Ayarlar → Windows Update altında bekleyen sistem ve güvenlik yaması kalmadığını doğrula.',
  },
  {
    id: 'chk-hz',
    group: 'Windows Kurulum',
    title: 'Monitör yenileme hızını (Hz) en yükseğe al',
    detail: 'Görüntü Ayarları → Gelişmiş Ekran bölümünden 120 / 144 / 165 / 240 Hz değerini elle seç.',
  },
  {
    id: 'chk-chipset',
    group: 'Sürücü & Güvenlik',
    title: 'Önce Chipset, sonra ekran kartı sürücüsünü kur',
    detail: 'AMD veya Intel yonga seti sürücüsünü kurup yeniden başlattıktan sonra GPU sürücüsüne geç.',
  },
  {
    id: 'chk-runtimes',
    group: 'Sürücü & Güvenlik',
    title: 'Visual C++, .NET ve DirectX paketlerini tamamla',
    detail: 'Oyunlarda ve uygulamalarda eksik DLL hatalarının önüne geçer.',
  },
  {
    id: 'chk-restore-point',
    group: 'Sürücü & Güvenlik',
    title: 'Temiz sistem geri yükleme noktası oluştur',
    detail: 'Tüm sürücüler kurulduktan sonra ileride sorun yaşarsanız bu temiz hâle dönebilirsiniz.',
  },
  {
    id: 'chk-defender',
    group: 'Sürücü & Güvenlik',
    title: 'Windows Güvenliği ve bulut korumasını doğrula',
    detail: 'Gerçek zamanlı korumanın açık olduğunu kontrol et ve hızlı tarama çalıştır.',
  },
  {
    id: 'chk-startup',
    group: 'Son Dokunuşlar',
    title: 'Başlangıç uygulamalarını sadeleştir',
    detail: 'Görev Yöneticisi → Başlangıç sekmesinden gereksiz programları devre dışı bırak.',
  },
  {
    id: 'chk-backup-usb',
    group: 'Son Dokunuşlar',
    title: 'Özel uygulama listenin JSON yedeğini sakla',
    detail: 'Bir sonraki formatta aynı listeyi ve profilleri saniyeler içinde geri yükle.',
  },
];

export const DNS_PRESETS: import('../types').DnsPreset[] = [
  {
    id: 'dns-cloudflare',
    name: 'Cloudflare',
    primary: '1.1.1.1',
    secondary: '1.0.0.1',
    note: 'Düşük gecikme ve gizlilik odaklı, günlük kullanım ile oyun için ideal.',
    powershellCommand: `$adapters = Get-NetAdapter | Where-Object {$_.Status -eq 'Up'}
foreach ($a in $adapters) {
  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ("1.1.1.1","1.0.0.1")
}
ipconfig /flushdns | Out-Null
Write-Host "Cloudflare DNS (1.1.1.1) etkinleştirildi." -ForegroundColor Green`,
  },
  {
    id: 'dns-google',
    name: 'Google Public DNS',
    primary: '8.8.8.8',
    secondary: '8.8.4.4',
    note: 'Yüksek erişilebilirlik ve küresel kararlılık sunan klasik DNS servisi.',
    powershellCommand: `$adapters = Get-NetAdapter | Where-Object {$_.Status -eq 'Up'}
foreach ($a in $adapters) {
  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ("8.8.8.8","8.8.4.4")
}
ipconfig /flushdns | Out-Null
Write-Host "Google DNS (8.8.8.8) etkinleştirildi." -ForegroundColor Green`,
  },
  {
    id: 'dns-quad9',
    name: 'Quad9 (Güvenlik)',
    primary: '9.9.9.9',
    secondary: '149.112.112.112',
    note: 'Bilinen zararlı alan adlarını DNS seviyesinde otomatik engeller.',
    powershellCommand: `$adapters = Get-NetAdapter | Where-Object {$_.Status -eq 'Up'}
foreach ($a in $adapters) {
  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ("9.9.9.9","149.112.112.112")
}
ipconfig /flushdns | Out-Null
Write-Host "Quad9 DNS (9.9.9.9) etkinleştirildi." -ForegroundColor Green`,
  },
  {
    id: 'dns-adguard',
    name: 'AdGuard DNS',
    primary: '94.140.14.14',
    secondary: '94.140.15.15',
    note: 'Reklam, izleyici ve zararlı alan adlarını ağ düzeyinde filtreler.',
    powershellCommand: `$adapters = Get-NetAdapter | Where-Object {$_.Status -eq 'Up'}
foreach ($a in $adapters) {
  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ("94.140.14.14","94.140.15.15")
}
ipconfig /flushdns | Out-Null
Write-Host "AdGuard DNS etkinleştirildi." -ForegroundColor Green`,
  },
  {
    id: 'dns-auto',
    name: 'Otomatik (Modem / DHCP)',
    primary: 'Otomatik',
    secondary: 'ISP Varsayılanı',
    note: 'Özel DNS ayarlarını sıfırlayıp ağ sağlayıcının varsayılan ayarlarına döner.',
    powershellCommand: `$adapters = Get-NetAdapter | Where-Object {$_.Status -eq 'Up'}
foreach ($a in $adapters) {
  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ResetServerAddresses
}
ipconfig /flushdns | Out-Null
Write-Host "DNS ayarları otomatiğe sıfırlandı." -ForegroundColor Green`,
  },
];

export const STARTUP_NETWORK_TOOLS = [
  {
    id: 'net-open-startup',
    title: 'Başlangıç Sekmesini Doğrudan Aç',
    description: 'Windows Görev Yöneticisi’ni doğrudan başlangıç uygulamaları sekmesinde başlatır.',
    command: 'taskmgr /0 /startup',
  },
  {
    id: 'net-list-startup',
    title: 'Başlangıç Programlarını Listele',
    description: 'Açılışta otomatik çalışan tüm programları ve komut yollarını terminalde gösterir.',
    command: 'Get-CimInstance Win32_StartupCommand | Select-Object Name, Command, Location | Format-Table -AutoSize',
  },
  {
    id: 'net-winsock-reset',
    title: 'Ağ Yığınını Sıfırla (Winsock & TCP/IP)',
    description: 'Kopma, paket kaybı veya sürücü sonrası ağ sorunlarını onarmak için ağ bileşenlerini yeniler.',
    command: 'netsh winsock reset; netsh int ip reset; ipconfig /flushdns',
  },
  {
    id: 'net-ping-test',
    title: 'Cloudflare ve Google Gecikme Ölçümü',
    description: 'Ethernet veya Wi-Fi bağlantınızın yanıt süresini hızlıca test eder.',
    command: 'Test-Connection -ComputerName 1.1.1.1,8.8.8.8 -Count 4 | Select-Object Address, ResponseTime',
  },
];

