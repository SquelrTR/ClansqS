import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  AppUpdateInfo,
  UpdateProgressPayload,
  WingetUpgradeItem,
} from '../types';
import { getNativeBridge } from '../utils/native';
import { formatBytes } from '../utils/system';

export const UPDATE_REPO_STORAGE_KEY = 'kurulum-pro:update-repo:v1';
export const AUTO_UPDATE_STORAGE_KEY = 'kurulum-pro:auto-check-updates:v1';
export const AUTO_INSTALL_UPDATE_STORAGE_KEY = 'kurulum-pro:auto-install-updates:v1';
export const DEFAULT_UPDATE_REPO = 'ClansqS/ClansqS';

interface UpdatesViewProps {
  onNotify: (msg: string) => void;
  initialAppUpdate?: AppUpdateInfo | null;
  onAppUpdateFound?: (info: AppUpdateInfo | null) => void;
}

const WEB_UPDATE_COMMANDS = [
  {
    id: 'cmd-list',
    title: 'Güncelleme bekleyen uygulamaları listele',
    description: 'Bilgisayarınızdaki eski sürümleri kurmadan önce gösterir.',
    command: 'winget upgrade --include-unknown',
  },
  {
    id: 'cmd-all',
    title: 'Tüm uygulamaları sessizce güncelle',
    description: 'Winget destekli tüm yazılımları en son sürüme yükseltir.',
    command: 'winget upgrade --all --silent --accept-package-agreements --accept-source-agreements',
  },
  {
    id: 'cmd-win',
    title: 'Windows Update ayarlarını aç',
    description: 'İşletim sistemi ve sürücü güncellemelerini doğrudan açar.',
    command: 'start ms-settings:windowsupdate',
  },
];

type RowStatus = 'idle' | 'updating' | 'ok' | 'error';

export function UpdatesView({
  onNotify,
  initialAppUpdate = null,
  onAppUpdateFound,
}: UpdatesViewProps) {
  const nativeBridge = getNativeBridge();
  const [subTab, setSubTab] = useState<'apps' | 'self'>(() =>
    initialAppUpdate?.hasUpdate ? 'self' : 'apps'
  );

  // PC Apps (Winget) state
  const [scanningApps, setScanningApps] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [wingetMissing, setWingetMissing] = useState(false);
  const [installingWingetCli, setInstallingWingetCli] = useState(false);
  const [repairingSource, setRepairingSource] = useState(false);
  const [upgrades, setUpgrades] = useState<WingetUpgradeItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rowStatus, setRowStatus] = useState<Record<string, { status: RowStatus; detail?: string }>>({});
  const [batchRunning, setBatchRunning] = useState(false);

  // Self-update (Kurulum Pro) state
  const [appVersion, setAppVersion] = useState('1.3.0');
  const [repoSlug, setRepoSlug] = useState(() => {
    try {
      return localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || DEFAULT_UPDATE_REPO;
    } catch {
      return DEFAULT_UPDATE_REPO;
    }
  });
  const [autoCheck, setAutoCheck] = useState(() => {
    try {
      return localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [autoInstall, setAutoInstall] = useState(() => {
    try {
      return localStorage.getItem(AUTO_INSTALL_UPDATE_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [checkingSelf, setCheckingSelf] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(initialAppUpdate);
  const [installingSelf, setInstallingSelf] = useState(false);
  const [progress, setProgress] = useState<UpdateProgressPayload | null>(null);

  useEffect(() => {
    if (!nativeBridge) return;
    nativeBridge.getAppVersion().then((v) => {
      if (v) setAppVersion(v);
    }).catch(() => {});

    const unsub = nativeBridge.onUpdateProgress((payload) => {
      setProgress(payload);
      if (payload.stage === 'downloading' || payload.stage === 'verifying' || payload.stage === 'applying' || payload.stage === 'launching') {
        setInstallingSelf(true);
      } else if (payload.stage === 'error') {
        setInstallingSelf(false);
      }
    });
    return unsub;
  }, [nativeBridge]);

  useEffect(() => {
    if (initialAppUpdate) setUpdateInfo(initialAppUpdate);
  }, [initialAppUpdate]);

  // Automatically scan PC Winget upgrades on opening the apps sub-tab
  useEffect(() => {
    if (subTab === 'apps' && nativeBridge && !hasScanned && !scanningApps) {
      handleScanUpgrades();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, nativeBridge]);

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleScanUpgrades() {
    if (!nativeBridge || scanningApps) return;
    setScanningApps(true);
    setScanError(null);
    setWingetMissing(false);
    setRowStatus({});
    try {
      const res = await nativeBridge.checkWingetUpdates();
      setHasScanned(true);
      if (!res.ok) {
        setUpgrades([]);
        setSelectedIds([]);
        const msg = res.error || 'Güncelleme listesi alınamadı.';
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(msg)) {
          setWingetMissing(true);
        }
        setScanError(msg);
        onNotify('Güncelleme taraması tamamlanamadı.');
      } else {
        setWingetMissing(false);
        setUpgrades(res.items);
        setSelectedIds(res.items.map((i) => i.id));
        onNotify(
          res.items.length === 0
            ? 'Tüm uygulamalar güncel.'
            : `${res.items.length} güncelleme bulundu.`
        );
      }
    } finally {
      setScanningApps(false);
    }
  }

  async function handleInstallWingetCli() {
    if (!nativeBridge || installingWingetCli) return;
    setInstallingWingetCli(true);
    try {
      const res = await nativeBridge.installWingetCli();
      if (res.ok) {
        setWingetMissing(false);
        setScanError(null);
        onNotify('Winget kuruldu! Güncellemeler yeniden taranıyor...');
        handleScanUpgrades();
      } else {
        onNotify(res.error || 'Winget otomatik kurulamadı.');
      }
    } finally {
      setInstallingWingetCli(false);
    }
  }

  async function handleRepairWingetSource() {
    if (!nativeBridge || repairingSource) return;
    setRepairingSource(true);
    try {
      const res = await nativeBridge.repairWingetSource();
      if (res.ok) {
        setScanError(null);
        onNotify('Winget kaynağı yenilendi! Güncellemeler tekrar taranıyor...');
        handleScanUpgrades();
      } else {
        onNotify(res.error || 'Winget kaynağı onarılamadı.');
      }
    } finally {
      setRepairingSource(false);
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleUpgradeSingle(item: WingetUpgradeItem) {
    if (!nativeBridge || batchRunning) return;
    setRowStatus((prev) => ({ ...prev, [item.id]: { status: 'updating' } }));
    const res = await nativeBridge.upgradeWinget(item.id);
    if (res.ok) {
      setRowStatus((prev) => ({
        ...prev,
        [item.id]: { status: 'ok', detail: 'Güncellendi' },
      }));
      onNotify(`${item.name} güncellendi.`);
    } else {
      const msg = (res.stderr || res.stdout || `Kod ${res.code}`).slice(0, 70);
      setRowStatus((prev) => ({
        ...prev,
        [item.id]: { status: 'error', detail: msg },
      }));
      onNotify(`${item.name} güncellenemedi.`);
    }
  }

  async function handleUpgradeSelected() {
    if (!nativeBridge || batchRunning || selectedIds.length === 0) return;
    setBatchRunning(true);
    let okCount = 0;
    let errCount = 0;
    try {
      for (const item of upgrades) {
        if (!selectedIds.includes(item.id)) continue;
        setRowStatus((prev) => ({ ...prev, [item.id]: { status: 'updating' } }));
        const res = await nativeBridge.upgradeWinget(item.id);
        if (res.ok) {
          okCount += 1;
          setRowStatus((prev) => ({
            ...prev,
            [item.id]: { status: 'ok', detail: 'Güncellendi' },
          }));
        } else {
          errCount += 1;
          setRowStatus((prev) => ({
            ...prev,
            [item.id]: {
              status: 'error',
              detail: (res.stderr || res.stdout || `Kod ${res.code}`).slice(0, 70),
            },
          }));
        }
      }
      onNotify(
        errCount === 0
          ? `${okCount} uygulama güncellendi.`
          : `Tamamlandı: ${okCount} başarılı, ${errCount} hata.`
      );
    } finally {
      setBatchRunning(false);
    }
  }

  async function handleUpgradeAll() {
    if (!nativeBridge || batchRunning) return;
    setBatchRunning(true);
    try {
      const res = await nativeBridge.upgradeAllWinget();
      if (res.ok) {
        onNotify('Tüm Winget güncellemeleri uygulandı.');
        handleScanUpgrades();
      } else {
        const msg = res.stderr || res.stdout || '';
        if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(msg)) {
          setWingetMissing(true);
          setScanError(msg || 'Winget bulunamadı.');
        }
        onNotify(`Toplu güncelleme tamamlanamadı: ${msg.slice(0, 70)}`);
      }
    } finally {
      setBatchRunning(false);
    }
  }

  function handleSaveAutoCheck(next: boolean) {
    setAutoCheck(next);
    try {
      localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
  }

  function handleSaveAutoInstall(next: boolean) {
    setAutoInstall(next);
    try {
      localStorage.setItem(AUTO_INSTALL_UPDATE_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
    onNotify(
      next
        ? 'Tam otomatik güncelleme açıldı (yeni sürümler kendiliğinden indirilir).'
        : 'Tam otomatik güncelleme kapatıldı (yalnızca bildirim verilir).'
    );
  }

  async function handleCheckSelfUpdate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const cleaned = repoSlug
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');

    try {
      if (cleaned) localStorage.setItem(UPDATE_REPO_STORAGE_KEY, cleaned);
      else localStorage.removeItem(UPDATE_REPO_STORAGE_KEY);
    } catch {
      // Ignore
    }

    if (!cleaned || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
      const err: AppUpdateInfo = {
        ok: false,
        currentVersion: appVersion,
        error: 'Geçerli bir GitHub depo adı girin (örnek: ClansqS/ClansqS).',
      };
      setUpdateInfo(err);
      return;
    }

    setRepoSlug(cleaned);
    setCheckingSelf(true);
    setProgress(null);
    try {
      let info: AppUpdateInfo;
      if (nativeBridge) {
        info = await nativeBridge.checkAppUpdate(cleaned);
      } else {
        const resp = await fetch(`https://api.github.com/repos/${cleaned}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!resp.ok) {
          info = {
            ok: false,
            currentVersion: appVersion,
            error: `GitHub yanıtı: HTTP ${resp.status}. Depo herkese açık ve yayınlanmış bir sürüm olmalı.`,
          };
        } else {
          const data = await resp.json();
          const latest = String(data.tag_name || '').replace(/^v/i, '').trim();
          const assets = Array.isArray(data.assets) ? data.assets : [];
          const otaZipAsset = assets.find((a: { name?: string }) =>
            /update.*\.zip$/i.test(String(a.name || ''))
          );
          const setupAsset =
            assets.find((a: { name?: string }) => /setup.*\.exe$/i.test(String(a.name || ''))) ||
            assets.find((a: { name?: string }) => /\.exe$/i.test(String(a.name || '')));
          const chosen = otaZipAsset || setupAsset;
          const hasNew = Boolean(latest) && compareVersions(latest, appVersion) > 0;
          info = {
            ok: true,
            currentVersion: appVersion,
            latestVersion: latest,
            hasUpdate: hasNew,
            releaseName: data.name || data.tag_name || latest,
            releaseNotes: String(data.body || '').trim(),
            publishedAt: data.published_at || '',
            htmlUrl: data.html_url || '',
            assetName: chosen?.name || '',
            assetSize: chosen?.size || 0,
            downloadUrl: chosen?.browser_download_url || '',
            updateMode: otaZipAsset ? 'in-app' : 'silent-setup',
          };
        }
      }
      setUpdateInfo(info);
      if (onAppUpdateFound) onAppUpdateFound(info.ok && info.hasUpdate ? info : null);
      if (info.ok) {
        onNotify(
          info.hasUpdate
            ? `Yeni sürüm bulundu: v${info.latestVersion}`
            : `Kurulum Pro güncel (v${info.currentVersion}).`
        );
      } else {
        onNotify(info.error || 'Güncelleme kontrol edilemedi.');
      }
    } catch {
      const err: AppUpdateInfo = {
        ok: false,
        currentVersion: appVersion,
        error: 'GitHub sunucusuna ulaşılamadı. İnternet bağlantınızı kontrol edin.',
      };
      setUpdateInfo(err);
    } finally {
      setCheckingSelf(false);
    }
  }

  async function handleInstallSelfUpdate() {
    if (!nativeBridge || !updateInfo?.downloadUrl || installingSelf) return;
    setInstallingSelf(true);
    setProgress({
      stage: 'downloading',
      percent: 0,
      receivedBytes: 0,
      totalBytes: updateInfo.assetSize || 0,
    });
    try {
      const res = await nativeBridge.downloadAndInstallUpdate(
        updateInfo.downloadUrl,
        updateInfo.assetName || `Kurulum-Pro-Update-${updateInfo.latestVersion}.zip`
      );
      if (res.ok) {
        onNotify('Güncelleme uygulama içine uygulanıyor, pencere yenilenecek...');
      } else {
        onNotify(res.error || 'Güncelleme indirilemedi.');
        setInstallingSelf(false);
      }
    } catch {
      onNotify('Güncelleme sırasında hata oluştu.');
      setInstallingSelf(false);
    }
  }

  const updateModeLabel =
    updateInfo?.updateMode === 'in-app'
      ? 'Uygulama içi canlı paket · Kurulum sihirbazı açılmaz'
      : updateInfo?.updateMode === 'portable'
        ? 'Taşınabilir yerinde güncelleme · Otomatik yenilenir'
        : 'Sessiz arka plan güncellemesi · Otomatik yenilenir';

  const updateActionLabel = installingSelf
    ? 'Güncelleniyor...'
    : updateInfo?.updateMode === 'in-app'
      ? 'İndir ve İçeriden Güncelle'
      : updateInfo?.updateMode === 'portable'
        ? 'İndir ve Yerinde Güncelle'
        : 'İndir ve Sessizce Güncelle';

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            Güncelleme Merkezi
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">
            Kurulu Windows programlarını Winget ile tek tıkla güncelleyin veya Kurulum Pro’yu
            kurulum sihirbazı açmadan kendi içinden yenileyin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full kp-panel self-start shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('apps')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'apps'
                ? 'bg-[#0a84ff] text-white'
                : 'text-[#98989d] hover:text-[#f5f5f7]'
            }`}
          >
            PC Uygulamaları
          </button>
          <button
            type="button"
            onClick={() => setSubTab('self')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'self'
                ? 'bg-[#0a84ff] text-white'
                : 'text-[#98989d] hover:text-[#f5f5f7]'
            }`}
          >
            Kurulum Pro v{appVersion}
            {updateInfo?.hasUpdate ? ' · Yeni' : ''}
          </button>
        </div>
      </div>

      {/* Tab 1: Installed PC Apps Updater (Winget) */}
      {subTab === 'apps' && (
        <div className="space-y-5 animate-view-enter">
          {nativeBridge ? (
            <>
              <div className="p-6 rounded-[22px] kp-panel flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[#f5f5f7]">
                    Yüklü Uygulama Tarayıcısı (Winget)
                  </h2>
                  <p className="text-sm text-[#98989d]">
                    Bilgisayarınızda kurulu yazılımlar için bekleyen sürüm güncellemelerini tek tıkla tarayın ve yükleyin.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={scanningApps || batchRunning}
                    onClick={handleScanUpgrades}
                    className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
                  >
                    {scanningApps ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    {scanningApps ? 'Taranıyor...' : 'Güncellemeleri Tara'}
                  </button>
                  <button
                    type="button"
                    disabled={batchRunning || scanningApps}
                    onClick={handleUpgradeAll}
                    className="h-10 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline disabled:opacity-50 text-[#f5f5f7] text-xs font-medium whitespace-nowrap apple-press"
                  >
                    Tümünü Güncelle
                  </button>
                </div>
              </div>

              {scanError && (
                <div className="p-4 rounded-[22px] bg-[#2a1215] border border-[#ff453a]/30 text-sm text-[#ff9b95] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-modal-enter">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{scanError}</span>
                  </div>
                  {wingetMissing ? (
                    <button
                      type="button"
                      disabled={installingWingetCli}
                      onClick={handleInstallWingetCli}
                      className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
                    >
                      {installingWingetCli ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      {installingWingetCli ? 'Winget Kuruluyor...' : 'Winget’i Otomatik Kur'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={repairingSource || scanningApps}
                      onClick={handleRepairWingetSource}
                      className="h-9 px-4 rounded-full bg-[#ff9f0a] hover:bg-[#ffb340] disabled:opacity-50 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
                    >
                      {repairingSource ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                      {repairingSource ? 'Kaynak Onarılıyor...' : 'Winget Kaynağını Onar'}
                    </button>
                  )}
                </div>
              )}

              {hasScanned && !scanError && upgrades.length === 0 && (
                <div className="py-14 px-6 rounded-[22px] kp-panel text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-[#30d158] mx-auto" />
                  <p className="text-base font-medium text-[#f5f5f7]">Tüm uygulamalar güncel</p>
                  <p className="text-sm text-[#98989d]">
                    Winget tarafından takip edilen yazılımlarınızda bekleyen güncelleme bulunmadı.
                  </p>
                </div>
              )}

              {upgrades.length > 0 && (
                <section className="rounded-[22px] kp-panel overflow-hidden">
                  <div className="px-5 py-3.5 hairline-b flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-[#f5f5f7] tabular-nums">
                      {upgrades.length} güncelleme bulundu · {selectedIds.length} seçili
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={batchRunning}
                        onClick={() =>
                          setSelectedIds(
                            selectedIds.length === upgrades.length ? [] : upgrades.map((u) => u.id)
                          )
                        }
                        className="text-xs font-medium text-[#98989d] hover:text-[#f5f5f7] whitespace-nowrap"
                      >
                        {selectedIds.length === upgrades.length ? 'Seçimi Kaldır' : 'Tümünü Seç'}
                      </button>
                      <button
                        type="button"
                        disabled={batchRunning || selectedIds.length === 0}
                        onClick={handleUpgradeSelected}
                        className="h-8 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap apple-press"
                      >
                        {batchRunning ? 'Güncelleniyor...' : `Seçilileri Güncelle (${selectedIds.length})`}
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {upgrades.map((item) => {
                      const selected = selectedIds.includes(item.id);
                      const st = rowStatus[item.id] || { status: 'idle' };
                      return (
                        <div
                          key={item.id}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              disabled={batchRunning}
                              onClick={() => toggleSelected(item.id)}
                              aria-pressed={selected}
                              aria-label={`${item.name} seç`}
                              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                selected
                                  ? 'bg-[#0a84ff] text-white'
                                  : 'bg-[#2c2c2e] text-transparent hover:text-[#98989d]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#f5f5f7] truncate">
                                {item.name}
                              </p>
                              <p className="text-xs text-[#636366] truncate font-mono">
                                {item.id} ·{' '}
                                <span className="tabular-nums text-[#98989d]">
                                  {item.currentVersion} →{' '}
                                  <span className="text-[#30d158]">{item.availableVersion}</span>
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {st.status === 'ok' && (
                              <span className="text-xs font-medium text-[#30d158] inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Güncellendi
                              </span>
                            )}
                            {st.status === 'error' && (
                              <span className="text-xs font-medium text-[#ff453a] max-w-[160px] truncate" title={st.detail}>
                                {st.detail || 'Hata'}
                              </span>
                            )}
                            {st.status !== 'ok' && (
                              <button
                                type="button"
                                disabled={batchRunning || st.status === 'updating'}
                                onClick={() => handleUpgradeSingle(item)}
                                className="h-8 px-3.5 rounded-full bg-[#0a84ff]/15 hover:bg-[#0a84ff] text-[#409cff] hover:text-white disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                              >
                                {st.status === 'updating' && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                {st.status === 'updating' ? 'Kuruluyor' : 'Güncelle'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="rounded-[22px] kp-panel overflow-hidden">
              <div className="px-6 py-4 hairline-b space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">
                  Uygulama ve Windows Güncelleme Komutları
                </h2>
                <p className="text-xs text-[#98989d]">
                  Kurulum Pro masaüstü (.exe) sürümünde güncellemeler doğrudan pencere içinden taranır ve kurulur.
                  Web önizlemesinde aşağıdaki komutları PowerShell’e kopyalayabilirsiniz.
                </p>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {WEB_UPDATE_COMMANDS.map((tool) => (
                  <div
                    key={tool.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-semibold text-[#f5f5f7]">{tool.title}</h3>
                      <p className="text-xs text-[#98989d]">{tool.description}</p>
                      <p className="text-xs font-mono text-[#636366] pt-1 break-all">{tool.command}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(tool.command, tool.title)}
                      className="h-9 px-4 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-center apple-press"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Kopyala
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Kurulum Pro In-App Self-Update (OTA) */}
      {subTab === 'self' && (
        <div className="space-y-5 animate-view-enter">
          <form
            onSubmit={handleCheckSelfUpdate}
            className="p-6 rounded-[22px] kp-panel space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[#f5f5f7]">
                  Uygulama İçi Otomatik Güncelleme (OTA)
                </h2>
                <p className="text-xs text-[#98989d]">
                  Mevcut sürüm: <strong className="font-mono text-[#f5f5f7]">v{appVersion}</strong> ·
                  Yeni sürümler her açılışta ve saatlik aralıklarla otomatik denetlenip kurulur.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                <button
                  type="button"
                  onClick={() => handleSaveAutoCheck(!autoCheck)}
                  aria-pressed={autoCheck}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press ${
                    autoCheck
                      ? 'bg-[#30d158]/15 text-[#30d158]'
                      : 'bg-[#1c1c1e] hairline text-[#98989d]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Açılışta kontrol: {autoCheck ? 'Açık' : 'Kapalı'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveAutoInstall(!autoInstall)}
                  aria-pressed={autoInstall}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press ${
                    autoInstall
                      ? 'bg-[#0a84ff]/20 text-[#409cff] border border-[#0a84ff]/35'
                      : 'bg-[#1c1c1e] hairline text-[#98989d]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Otomatik İndir & Uygula: {autoInstall ? 'Açık' : 'Kapalı'}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder="kullanici/depo (örnek: ClansqS/ClansqS)"
                className="flex-1 h-10 px-4 rounded-full bg-black hairline text-sm font-mono text-[#f5f5f7] placeholder:text-[#636366] focus:border-[#0a84ff] focus:outline-none"
              />
              <button
                type="submit"
                disabled={checkingSelf || installingSelf}
                className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
              >
                {checkingSelf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {checkingSelf ? 'Kontrol ediliyor...' : 'Güncelleme Kontrol Et'}
              </button>
            </div>
          </form>

          {updateInfo && !updateInfo.ok && (
            <div className="p-4 rounded-[22px] bg-[#2a1215] border border-[#ff453a]/30 text-sm text-[#ff9b95] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{updateInfo.error}</span>
            </div>
          )}

          {updateInfo?.ok && !updateInfo.hasUpdate && (
            <div className="p-6 rounded-[22px] kp-panel flex items-center gap-3.5">
              <CheckCircle2 className="w-6 h-6 text-[#30d158] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#f5f5f7]">Kurulum Pro güncel</p>
                <p className="text-xs text-[#98989d] tabular-nums">
                  En son sürüm: v{updateInfo.latestVersion || updateInfo.currentVersion} (kurulu: v
                  {updateInfo.currentVersion})
                </p>
              </div>
            </div>
          )}

          {updateInfo?.ok && updateInfo.hasUpdate && (
            <section className="p-6 rounded-[22px] kp-panel-active space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#409cff] tabular-nums inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Yeni sürüm hazır · v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                  </p>
                  <h3 className="text-lg font-semibold text-[#f5f5f7]">
                    {updateInfo.releaseName || `Kurulum Pro v${updateInfo.latestVersion}`}
                  </h3>
                  <p className="text-xs text-[#98989d]">{updateModeLabel}</p>
                  {updateInfo.assetName && (
                    <p className="text-xs font-mono text-[#636366]">
                      {updateInfo.assetName}
                      {updateInfo.assetSize ? ` · ${formatBytes(updateInfo.assetSize)}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {nativeBridge && updateInfo.downloadUrl ? (
                    <button
                      type="button"
                      disabled={installingSelf}
                      onClick={handleInstallSelfUpdate}
                      className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
                    >
                      {installingSelf ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      {updateActionLabel}
                    </button>
                  ) : (
                    updateInfo.htmlUrl && (
                      <a
                        href={updateInfo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
                      >
                        Sürümü İndir
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )
                  )}
                </div>
              </div>

              {progress && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#f5f5f7] tabular-nums">
                    <span>
                      {progress.stage === 'downloading'
                        ? 'Uygulama içi güncelleme paketi indiriliyor...'
                        : progress.stage === 'verifying'
                          ? 'Paket bütünlüğü doğrulanıyor...'
                          : progress.stage === 'applying'
                            ? 'Güncelleme uygulanıyor, yeniden başlatılıyor...'
                            : progress.stage === 'launching'
                              ? 'Yeni sürüm açılıyor...'
                              : progress.message || 'Hata oluştu'}
                    </span>
                    <span>%{progress.percent}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="relative h-full rounded-full bg-[#0a84ff] transition-[width] duration-200 overflow-hidden"
                      style={{ width: `${progress.percent}%` }}
                    >
                      {progress.percent > 0 && progress.percent < 100 && (
                        <span className="kp-bar-shimmer" aria-hidden="true" />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {updateInfo.releaseNotes && (
                <pre className="p-4 rounded-2xl bg-black hairline text-xs font-sans text-[#f5f5f7] whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {updateInfo.releaseNotes}
                </pre>
              )}
            </section>
          )}

          {/* How OTA works cleanly */}
          <section className="p-6 rounded-[22px] kp-panel space-y-2.5">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">
              Uygulama İçi Güncelleme Nasıl Çalışır?
            </h3>
            <p className="text-xs text-[#98989d] leading-relaxed">
              Yeni bir sürüm yayınlandığında Kurulum Pro tüm setup dosyasını indirmek yerine yalnızca
              hafif uygulama paketini (<code className="font-mono text-[#f5f5f7]">Kurulum-Pro-Update-*.zip</code>) indirir,
              arka planda günceller ve 1–2 saniye içinde doğrudan yeni sürüme geçerek pencereyi yeniden açar.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function compareVersions(a: string, b: string): number {
  const pa = a.split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}
