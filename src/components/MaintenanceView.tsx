import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOutput,
  FolderUp,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import {
  getNativeBridge,
  type NativeBatteryReport,
  type NativeInstalledApp,
  type NativeSystemErrorEvent,
  type NativeWifiProfile,
} from '../utils/native';
import { triggerFileDownload } from '../utils/scripts';

interface MaintenanceViewProps {
  onNotify: (msg: string) => void;
}

type MaintenanceTab = 'uninstaller' | 'backup' | 'health';

export function MaintenanceView({ onNotify }: MaintenanceViewProps) {
  const nativeBridge = getNativeBridge();
  const [tab, setTab] = useState<MaintenanceTab>('uninstaller');

  // Uninstaller state
  const [apps, setApps] = useState<NativeInstalledApp[]>([]);
  const [appsLoaded, setAppsLoaded] = useState(false);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsQuery, setAppsQuery] = useState('');
  const [appsSort, setAppsSort] = useState<'name' | 'size'>('size');
  const [preferSilentUninstall, setPreferSilentUninstall] = useState(false);
  const [uninstallingName, setUninstallingName] = useState<string | null>(null);
  const [uninstallFeedback, setUninstallFeedback] = useState<{
    app: NativeInstalledApp;
    ok: boolean;
    message: string;
  } | null>(null);

  // Backup state
  const [driverBusy, setDriverBusy] = useState<'export' | 'restore' | null>(null);
  const [driverLog, setDriverLog] = useState<string | null>(null);
  const [wifiProfiles, setWifiProfiles] = useState<NativeWifiProfile[]>([]);
  const [wifiLoaded, setWifiLoaded] = useState(false);
  const [wifiLoading, setWifiLoading] = useState(false);
  const [showWifiPasswords, setShowWifiPasswords] = useState(false);

  // Health state
  const [healthBusy, setHealthBusy] = useState<'sfc' | 'dism' | 'battery' | 'errors' | null>(null);
  const [scanOutput, setScanOutput] = useState<{ title: string; text: string; ok: boolean } | null>(null);
  const [battery, setBattery] = useState<NativeBatteryReport | null>(null);
  const [errors, setErrors] = useState<NativeSystemErrorEvent[]>([]);
  const [errorsLoaded, setErrorsLoaded] = useState(false);

  const loadInstalledApps = useCallback(async () => {
    if (!nativeBridge) return;
    setAppsLoading(true);
    try {
      const res = await nativeBridge.listInstalledApps();
      if (res.ok) setApps(res.apps);
      else onNotify(res.error || 'Yüklü programlar okunamadı.');
      setAppsLoaded(true);
    } finally {
      setAppsLoading(false);
    }
  }, [nativeBridge, onNotify]);

  const loadWifiProfiles = useCallback(async () => {
    if (!nativeBridge) return;
    setWifiLoading(true);
    try {
      const res = await nativeBridge.getWifiProfiles();
      if (res.ok) setWifiProfiles(res.profiles);
      else onNotify(res.error || 'Wi-Fi profilleri okunamadı.');
      setWifiLoaded(true);
    } finally {
      setWifiLoading(false);
    }
  }, [nativeBridge, onNotify]);

  const loadRecentErrors = useCallback(async () => {
    if (!nativeBridge) return;
    setHealthBusy('errors');
    try {
      const res = await nativeBridge.getRecentErrors();
      if (res.ok) setErrors(res.events);
      else onNotify(res.error || 'Olay günlüğü okunamadı.');
      setErrorsLoaded(true);
    } finally {
      setHealthBusy(null);
    }
  }, [nativeBridge, onNotify]);

  useEffect(() => {
    if (!nativeBridge) return;
    if (tab === 'uninstaller' && !appsLoaded && !appsLoading) loadInstalledApps();
    if (tab === 'backup' && !wifiLoaded && !wifiLoading) loadWifiProfiles();
    if (tab === 'health' && !errorsLoaded && !healthBusy) loadRecentErrors();
  }, [
    tab,
    nativeBridge,
    appsLoaded,
    appsLoading,
    loadInstalledApps,
    wifiLoaded,
    wifiLoading,
    loadWifiProfiles,
    errorsLoaded,
    healthBusy,
    loadRecentErrors,
  ]);

  const visibleApps = useMemo(() => {
    const q = appsQuery.trim().toLocaleLowerCase('tr-TR');
    const filtered = apps.filter((a) => {
      if (!q) return true;
      return (
        a.name.toLocaleLowerCase('tr-TR').includes(q) ||
        a.publisher.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
    return [...filtered].sort((a, b) => {
      if (appsSort === 'size') return (b.sizeMb || 0) - (a.sizeMb || 0);
      return a.name.localeCompare(b.name, 'tr-TR');
    });
  }, [apps, appsQuery, appsSort]);

  async function handleUninstall(appItem: NativeInstalledApp) {
    if (!nativeBridge || uninstallingName) return;
    setUninstallingName(appItem.name);
    setUninstallFeedback(null);
    try {
      const res = await nativeBridge.uninstallApp(appItem.uninstallString, preferSilentUninstall);
      if (res.ok) {
        const msg = res.rebootRequired
          ? `${appItem.name} kaldırıldı (değişikliklerin tamamlanması için yeniden başlatma gerekebilir).`
          : `${appItem.name} kaldırma işlemi tamamlandı.`;
        setUninstallFeedback({ app: appItem, ok: true, message: msg });
        onNotify(`${appItem.name} kaldırıldı.`);
        await loadInstalledApps();
      } else {
        const msg = res.error || `${appItem.name} kaldırılamadı.`;
        setUninstallFeedback({ app: appItem, ok: false, message: msg });
        onNotify(msg.slice(0, 90));
      }
    } finally {
      setUninstallingName(null);
    }
  }

  async function handleUninstallWinget(appItem: NativeInstalledApp) {
    if (!nativeBridge || uninstallingName) return;
    setUninstallingName(appItem.name);
    setUninstallFeedback(null);
    try {
      const res = await nativeBridge.uninstallWinget(appItem.name);
      if (res.ok) {
        const msg = `${appItem.name} WinGet üzerinden başarıyla kaldırıldı.`;
        setUninstallFeedback({ app: appItem, ok: true, message: msg });
        onNotify(msg);
        await loadInstalledApps();
      } else {
        const msg = res.error || `${appItem.name} WinGet üzerinden kaldırılamadı.`;
        setUninstallFeedback({ app: appItem, ok: false, message: msg });
        onNotify(msg.slice(0, 90));
      }
    } finally {
      setUninstallingName(null);
    }
  }

  async function handleExportDrivers() {
    if (!nativeBridge || driverBusy) return;
    setDriverBusy('export');
    setDriverLog(null);
    try {
      const res = await nativeBridge.exportDrivers();
      if (res.canceled) return;
      if (res.ok) {
        setDriverLog(`Sürücüler başarıyla yedeklendi: ${res.folder}`);
        onNotify('Sürücü yedeklemesi tamamlandı.');
      } else {
        setDriverLog(res.error || 'Sürücü yedeklenemedi.');
        onNotify(res.error || 'Sürücü yedekleme başarısız.');
      }
    } finally {
      setDriverBusy(null);
    }
  }

  async function handleRestoreDrivers() {
    if (!nativeBridge || driverBusy) return;
    setDriverBusy('restore');
    setDriverLog(null);
    try {
      const res = await nativeBridge.restoreDrivers();
      if (res.canceled) return;
      if (res.ok) {
        setDriverLog(`Sürücüler başarıyla geri yüklendi: ${res.folder}`);
        onNotify('Sürücüler geri yüklendi.');
      } else {
        setDriverLog(res.error || 'Sürücü geri yüklenemedi.');
        onNotify(res.error || 'Sürücü geri yükleme başarısız.');
      }
    } finally {
      setDriverBusy(null);
    }
  }

  function handleExportWifiJson() {
    const content = JSON.stringify(
      { exportedAt: new Date().toISOString(), wifiProfiles },
      null,
      2
    );
    triggerFileDownload('kurulum-pro-wifi-yedek.json', content, 'application/json;charset=utf-8');
    onNotify('Wi-Fi profilleri JSON olarak indirildi.');
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleRunIntegrity(kind: 'sfc' | 'dism') {
    const cmd =
      kind === 'sfc'
        ? 'sfc /scannow'
        : 'DISM /Online /Cleanup-Image /RestoreHealth';
    const title = kind === 'sfc' ? 'SFC Sistem Dosyası Taraması' : 'DISM İmaj Onarımı';
    if (!nativeBridge) {
      handleCopyText(cmd, title);
      return;
    }
    if (healthBusy) return;
    setHealthBusy(kind);
    try {
      const res = await nativeBridge.runPowerShell(cmd);
      setScanOutput({
        title,
        text: (res.stdout || res.stderr || (res.ok ? 'Tamamlandı.' : 'Hata oluştu.')).slice(0, 3500),
        ok: res.ok,
      });
      onNotify(res.ok ? `${title} tamamlandı.` : `${title} hata verdi (yönetici izni gerekebilir).`);
    } finally {
      setHealthBusy(null);
    }
  }

  async function handleCheckBattery() {
    if (!nativeBridge) {
      handleCopyText('powercfg /batteryreport', 'Pil sağlığı raporu komutu');
      return;
    }
    if (healthBusy) return;
    setHealthBusy('battery');
    try {
      const res = await nativeBridge.getBatteryReport();
      setBattery(res);
      if (res.ok && res.hasBattery) {
        onNotify(`Pil sağlığı: %${res.healthPercent ?? '?'}`);
      } else {
        onNotify(res.error || 'Pil algılanamadı (masaüstü PC olabilir).');
      }
    } finally {
      setHealthBusy(null);
    }
  }

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-white">
            Bakım ve Araçlar
          </h1>
          <p className="text-sm text-[#a1a1aa] max-w-2xl">
            Program kaldırma, format öncesi sürücü/Wi-Fi yedekleme ve Windows sistem sağlığı kontrolleri.
          </p>
        </div>

        <div className="flex items-center p-1 rounded-full bg-[#18181c] border border-white/[0.08] self-start overflow-x-auto max-w-full shadow-inner">
          <button
            type="button"
            onClick={() => setTab('uninstaller')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 apple-press ${
              tab === 'uninstaller'
                ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Program Kaldır
          </button>
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 apple-press ${
              tab === 'backup'
                ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Sürücü & Wi-Fi
          </button>
          <button
            type="button"
            onClick={() => setTab('health')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 apple-press ${
              tab === 'health'
                ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Sağlık & Rapor
          </button>
        </div>
      </div>

      {/* TAB 1: UNINSTALLER */}
      {tab === 'uninstaller' && (
        <div className="space-y-4 animate-view-enter">
          {!nativeBridge ? (
            <div className="p-8 rounded-2xl apple-card space-y-2">
              <h2 className="text-base font-semibold text-white">Masaüstü Uygulaması Gerekli</h2>
              <p className="text-sm text-[#a1a1aa] max-w-xl leading-relaxed">
                Bilgisayarınızda yüklü programları boyutlarıyla listeleyip doğrudan kaldırmak için Kurulum Pro Windows (.exe) sürümünü kullanın.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#71717a] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={appsQuery}
                    onChange={(e) => setAppsQuery(e.target.value)}
                    placeholder="Program veya yayıncı ara..."
                    className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#18181c] border border-white/10 text-sm text-white placeholder:text-[#71717a] focus:border-[#0a84ff] focus:outline-none transition-colors"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-pressed={preferSilentUninstall}
                    onClick={() => setPreferSilentUninstall((v) => !v)}
                    className={`h-10 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                      preferSilentUninstall
                        ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/50 text-[#0a84ff]'
                        : 'apple-btn-secondary text-[#a1a1aa]'
                    }`}
                  >
                    Sessiz Mod: {preferSilentUninstall ? 'Açık' : 'Kapalı'}
                  </button>
                  <select
                    aria-label="Sıralama"
                    value={appsSort}
                    onChange={(e) => setAppsSort(e.target.value as 'name' | 'size')}
                    className="h-10 pl-4 pr-8 rounded-xl bg-[#18181c] border border-white/10 text-xs font-medium text-white focus:border-[#0a84ff] focus:outline-none cursor-pointer"
                  >
                    <option value="size" className="bg-[#18181c]">Boyuta Göre</option>
                    <option value="name" className="bg-[#18181c]">İsme Göre (A-Z)</option>
                  </select>
                  <button
                    type="button"
                    disabled={appsLoading}
                    onClick={loadInstalledApps}
                    className="apple-btn-secondary h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
                    Yenile
                  </button>
                </div>
              </div>

              {uninstallFeedback && (
                <div
                  className={`p-4 px-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-modal-enter ${
                    uninstallFeedback.ok
                      ? 'bg-[#30d158]/10 border-[#30d158]/35 text-[#30d158]'
                      : 'bg-[#ff453a]/10 border-[#ff453a]/35 text-[#ff6961]'
                  }`}
                >
                  <p className="text-xs leading-relaxed">{uninstallFeedback.message}</p>
                  {!uninstallFeedback.ok && (
                    <button
                      type="button"
                      disabled={uninstallingName !== null}
                      onClick={() => handleUninstallWinget(uninstallFeedback.app)}
                      className="apple-btn-primary h-8 px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto disabled:opacity-50"
                    >
                      WinGet ile Kaldır
                    </button>
                  )}
                </div>
              )}

              <section className="apple-card rounded-2xl overflow-hidden">
                <div className="px-6 py-3.5 hairline-b flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717a]">
                  <span className="tabular-nums">{visibleApps.length} program listeleniyor</span>
                  <span>Standart sihirbaz veya WinGet ile güvenli kaldırma</span>
                </div>

                {appsLoading && apps.length === 0 ? (
                  <div className="px-6 py-8 text-xs text-[#a1a1aa] inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Yüklü programlar taranıyor...
                  </div>
                ) : visibleApps.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-[#71717a]">
                    Eşleşen program bulunamadı.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06] max-h-[560px] overflow-y-auto">
                    {visibleApps.map((item) => {
                      const busy = uninstallingName === item.name;
                      return (
                        <div
                          key={`${item.name}-${item.version}`}
                          className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-medium text-white truncate">{item.name}</p>
                            <p className="text-xs text-[#71717a] truncate">
                              {item.publisher || 'Bilinmeyen yayıncı'}
                              {item.version ? ` · v${item.version}` : ''}
                              {item.hasQuiet ? ' · Sessiz destekli' : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                            <span className="text-xs font-mono text-[#a1a1aa] tabular-nums mr-1">
                              {item.sizeMb > 0
                                ? item.sizeMb >= 1024
                                  ? `${(item.sizeMb / 1024).toFixed(2)} GB`
                                  : `${item.sizeMb.toFixed(0)} MB`
                                : '—'}
                            </span>
                            <button
                              type="button"
                              disabled={uninstallingName !== null}
                              onClick={() => handleUninstallWinget(item)}
                              title="WinGet ile zorla/sessiz kaldır"
                              className="apple-btn-secondary h-8 px-3 rounded-xl text-xs font-medium whitespace-nowrap disabled:opacity-50"
                            >
                              WinGet
                            </button>
                            <button
                              type="button"
                              disabled={uninstallingName !== null}
                              onClick={() => handleUninstall(item)}
                              className="h-8 px-3.5 rounded-xl bg-[#ff453a]/15 hover:bg-[#ff453a]/25 text-[#ff6961] border border-[#ff453a]/30 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
                            >
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                              {busy ? 'Kaldırılıyor' : 'Kaldır'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: DRIVER & WI-FI BACKUP */}
      {tab === 'backup' && (
        <div className="space-y-6 animate-view-enter">
          <section className="apple-card rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Windows Sürücü Yedekleme ve Geri Yükleme
              </h2>
              <p className="text-xs text-[#a1a1aa] leading-relaxed max-w-2xl">
                Format atmadan önce tüm üçüncü parti sürücülerinizi (`pnputil`) bir klasöre veya USB belleğe yedekleyin;
                format sonrası tek tıkla geri yükleyin. Yönetici izni gerektirir.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {nativeBridge ? (
                <>
                  <button
                    type="button"
                    disabled={driverBusy !== null}
                    onClick={handleExportDrivers}
                    className="apple-btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                  >
                    {driverBusy === 'export' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FolderOutput className="w-4 h-4" />
                    )}
                    Sürücüleri Yedekle
                  </button>
                  <button
                    type="button"
                    disabled={driverBusy !== null}
                    onClick={handleRestoreDrivers}
                    className="apple-btn-secondary h-10 px-5 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                  >
                    {driverBusy === 'restore' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FolderUp className="w-4 h-4" />
                    )}
                    Klasörden Geri Yükle
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'mkdir "$env:USERPROFILE\\Desktop\\Surucu-Yedek" -Force; pnputil /export-driver * "$env:USERPROFILE\\Desktop\\Surucu-Yedek"',
                        'Sürücü yedekleme komutu'
                      )
                    }
                    className="apple-btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Yedekleme Komutunu Kopyala
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'pnputil /add-driver "$env:USERPROFILE\\Desktop\\Surucu-Yedek\\*.inf" /subdirs /install',
                        'Sürücü geri yükleme komutu'
                      )
                    }
                    className="apple-btn-secondary h-10 px-5 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Geri Yükleme Komutunu Kopyala
                  </button>
                </>
              )}
            </div>
            {driverLog && (
              <p className="text-xs font-mono text-[#a1a1aa] p-3.5 rounded-xl bg-black/60 border border-white/10">
                {driverLog}
              </p>
            )}
          </section>

          <section className="apple-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-[#0a84ff]" />
                <div>
                  <h2 className="text-base font-semibold text-white tracking-tight">
                    Kayıtlı Wi-Fi Profilleri ve Şifreleri
                  </h2>
                  <p className="text-xs text-[#71717a]">
                    Şifreler yalnızca sizin cihazınızda okunur, hiçbir yere gönderilmez.
                  </p>
                </div>
              </div>
              {nativeBridge && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWifiPasswords((v) => !v)}
                    className="apple-btn-secondary h-8 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {showWifiPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showWifiPasswords ? 'Gizle' : 'Şifreleri Göster'}
                  </button>
                  {wifiProfiles.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportWifiJson}
                      className="apple-btn-primary h-8 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      JSON İndir
                    </button>
                  )}
                </div>
              )}
            </div>

            {!nativeBridge ? (
              <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#a1a1aa]">
                  Wi-Fi listesini ve şifrelerini doğrudan masaüstü (.exe) uygulamasında görebilir veya aşağıdaki PowerShell komutunu kullanabilirsiniz.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      '(netsh wlan show profiles) | Select-String ":\\s+(.+)$" | ForEach-Object { $n=$_.Matches.Groups[1].Value.Trim(); netsh wlan show profile name="$n" key=clear | Select-String "SSID|Key Content|Anahtar" }',
                      'Wi-Fi şifre komutu'
                    )
                  }
                  className="apple-btn-secondary h-8 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  Komutu Kopyala
                </button>
              </div>
            ) : wifiLoading ? (
              <div className="px-6 py-6 text-xs text-[#a1a1aa] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Wi-Fi profilleri okunuyor...
              </div>
            ) : wifiProfiles.length === 0 ? (
              <div className="px-6 py-6 text-xs text-[#71717a]">
                Kayıtlı Wi-Fi profili bulunamadı (yalnızca kablolu bağlantı kullanılıyor olabilir).
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {wifiProfiles.map((p) => (
                  <div
                    key={p.ssid}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{p.ssid}</p>
                      <p className="text-xs text-[#71717a]">{p.auth || 'WPA/WPA2'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono text-[#a1a1aa] tabular-nums">
                        {p.password ? (showWifiPasswords ? p.password : '••••••••••') : 'Şifresiz'}
                      </span>
                      {p.password && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(p.password, `${p.ssid} şifresi`)}
                          aria-label={`${p.ssid} şifresini kopyala`}
                          className="apple-btn-secondary h-8 w-8 rounded-xl text-[#a1a1aa] hover:text-white inline-flex items-center justify-center"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SYSTEM HEALTH & REPORTS */}
      {tab === 'health' && (
        <div className="space-y-6 animate-view-enter">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="apple-card rounded-2xl p-5 flex flex-col justify-between gap-4 animate-stagger-in stagger-0 hover:border-white/20 transition-all duration-200">
              <div className="space-y-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0a84ff]" />
                <h3 className="text-sm font-semibold text-white tracking-tight">SFC Bütünlük Taraması</h3>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Bozuk Windows çekirdek dosyalarını tarar ve otomatik onarır.
                </p>
              </div>
              <button
                type="button"
                disabled={healthBusy !== null}
                onClick={() => handleRunIntegrity('sfc')}
                className="apple-btn-secondary h-9 px-4 rounded-xl text-xs font-semibold text-[#0a84ff] hover:text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {healthBusy === 'sfc' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {nativeBridge ? (healthBusy === 'sfc' ? 'Taranıyor...' : 'SFC Başlat') : 'Komutu Kopyala'}
              </button>
            </div>

            <div className="apple-card rounded-2xl p-5 flex flex-col justify-between gap-4 animate-stagger-in stagger-1 hover:border-white/20 transition-all duration-200">
              <div className="space-y-1.5">
                <ShieldCheck className="w-4 h-4 text-[#30d158]" />
                <h3 className="text-sm font-semibold text-white tracking-tight">DISM İmaj Onarımı</h3>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Windows bileşen deposunu Microsoft kaynağından doğrular ve onarır.
                </p>
              </div>
              <button
                type="button"
                disabled={healthBusy !== null}
                onClick={() => handleRunIntegrity('dism')}
                className="apple-btn-secondary h-9 px-4 rounded-xl text-xs font-semibold text-[#30d158] hover:text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {healthBusy === 'dism' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {nativeBridge ? (healthBusy === 'dism' ? 'Onarılıyor...' : 'DISM Başlat') : 'Komutu Kopyala'}
              </button>
            </div>

            <div className="apple-card rounded-2xl p-5 flex flex-col justify-between gap-4 animate-stagger-in stagger-2 hover:border-white/20 transition-all duration-200">
              <div className="space-y-1.5">
                <BatteryCharging className="w-4 h-4 text-[#ff9f0a]" />
                <h3 className="text-sm font-semibold text-white tracking-tight">Pil Sağlığı Raporu</h3>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Dizüstü bilgisayarlarda tasarım kapasitesi, tam dolum ve döngü sayısını ölçer.
                </p>
              </div>
              <button
                type="button"
                disabled={healthBusy !== null}
                onClick={handleCheckBattery}
                className="apple-btn-secondary h-9 px-4 rounded-xl text-xs font-semibold text-[#ff9f0a] hover:text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {healthBusy === 'battery' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {nativeBridge ? 'Raporu Oluştur' : 'Komutu Kopyala'}
              </button>
            </div>
          </div>

          {battery && battery.ok && battery.hasBattery && (
            <section className="apple-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1">
                <div>
                  <p className="text-xs text-[#71717a]">Pil Sağlığı</p>
                  <p className="text-xl font-semibold text-[#30d158] tabular-nums">
                    %{battery.healthPercent ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717a]">Tasarım Kapasitesi</p>
                  <p className="text-base font-semibold text-white tabular-nums">
                    {battery.designMwh?.toLocaleString('tr-TR')} mWh
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717a]">Tam Şarj Kapasitesi</p>
                  <p className="text-base font-semibold text-white tabular-nums">
                    {battery.fullMwh?.toLocaleString('tr-TR')} mWh
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717a]">Şarj Döngüsü</p>
                  <p className="text-base font-semibold text-white tabular-nums">
                    {battery.cycleCount ?? '—'}
                  </p>
                </div>
              </div>
              {battery.reportPath && nativeBridge && (
                <button
                  type="button"
                  onClick={() => nativeBridge.openPath(battery.reportPath!)}
                  className="apple-btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  Tam Raporu Aç
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </section>
          )}

          {scanOutput && (
            <section className="apple-card rounded-2xl overflow-hidden">
              <div className="px-6 py-3.5 hairline-b flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">{scanOutput.title}</h3>
                <span className={`text-xs font-medium ${scanOutput.ok ? 'text-[#30d158]' : 'text-[#ff453a]'}`}>
                  {scanOutput.ok ? 'Tamamlandı' : 'Hata'}
                </span>
              </div>
              <pre className="p-5 bg-black/60 text-xs font-mono text-[#a1a1aa] overflow-x-auto whitespace-pre-wrap max-h-64 leading-relaxed">
                {scanOutput.text}
              </pre>
            </section>
          )}

          {/* Recent Windows Critical / Error Events */}
          <section className="apple-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 hairline-b flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#ff9f0a]" />
                <div>
                  <h2 className="text-base font-semibold text-white tracking-tight">
                    Son Kritik Hatalar & Mavi Ekran Özeti (14 Gün)
                  </h2>
                </div>
              </div>
              {nativeBridge && (
                <button
                  type="button"
                  disabled={healthBusy === 'errors'}
                  onClick={loadRecentErrors}
                  className="apple-btn-secondary h-8 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${healthBusy === 'errors' ? 'animate-spin' : ''}`} />
                  Yenile
                </button>
              )}
            </div>

            {!nativeBridge ? (
              <div className="px-6 py-5 text-xs text-[#a1a1aa]">
                Windows Olay Günlüğü özeti masaüstü (.exe) uygulamasında doğrudan okunur.
              </div>
            ) : healthBusy === 'errors' && errors.length === 0 ? (
              <div className="px-6 py-6 text-xs text-[#a1a1aa] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Sistem olayları taranıyor...
              </div>
            ) : errors.length === 0 ? (
              <div className="px-6 py-6 text-xs text-[#30d158]">
                Son 14 günde kritik sistem hatası veya beklenmedik kapanma kaydı bulunamadı.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-80 overflow-y-auto">
                {errors.map((ev, idx) => (
                  <div key={`${ev.time}-${ev.eventId}-${idx}`} className="px-6 py-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-white">
                        <span
                          className={ev.level === 'Kritik' ? 'text-[#ff453a]' : 'text-[#ff9f0a]'}
                        >
                          {ev.level}
                        </span>{' '}
                        · {ev.source} · ID {ev.eventId}
                      </span>
                      <span className="font-mono text-[#71717a] tabular-nums">{ev.time}</span>
                    </div>
                    <p className="text-xs text-[#a1a1aa] leading-relaxed">{ev.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
