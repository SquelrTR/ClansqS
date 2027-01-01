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
  const [subTab, setSubTab] = useState<'apps' | 'self'>('apps');

  // PC Apps (Winget) state
  const [scanningApps, setScanningApps] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [upgrades, setUpgrades] = useState<WingetUpgradeItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rowStatus, setRowStatus] = useState<Record<string, { status: RowStatus; detail?: string }>>({});
  const [batchRunning, setBatchRunning] = useState(false);

  // Self-update (Kurulum Pro) state
  const [appVersion, setAppVersion] = useState('1.1.0');
  const [repoSlug, setRepoSlug] = useState(() => {
    try {
      return localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [autoCheck, setAutoCheck] = useState(() => {
    try {
      return localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== 'false';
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
    });
    return unsub;
  }, [nativeBridge]);

  useEffect(() => {
    if (initialAppUpdate) setUpdateInfo(initialAppUpdate);
  }, [initialAppUpdate]);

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
    setRowStatus({});
    try {
      const res = await nativeBridge.checkWingetUpdates();
      setHasScanned(true);
      if (!res.ok) {
        setUpgrades([]);
        setSelectedIds([]);
        setScanError(res.error || 'Güncelleme listesi alınamadı.');
        onNotify('Güncelleme taraması tamamlanamadı.');
      } else {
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
        onNotify(`Toplu güncelleme tamamlanamadı: ${(res.stderr || res.stdout || '').slice(0, 70)}`);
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
        error: 'Geçerli bir GitHub depo adı girin (örnek: kullanici/kurulum-pro).',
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
        // Direct browser GitHub API check so web users can verify releases too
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
          const setupAsset =
            assets.find((a: { name?: string }) => /setup.*\.exe$/i.test(String(a.name || ''))) ||
            assets.find((a: { name?: string }) => /\.exe$/i.test(String(a.name || '')));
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
            assetName: setupAsset?.name || '',
            assetSize: setupAsset?.size || 0,
            downloadUrl: setupAsset?.browser_download_url || '',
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
    setProgress({ stage: 'downloading', percent: 0, receivedBytes: 0, totalBytes: updateInfo.assetSize || 0 });
    try {
      const res = await nativeBridge.downloadAndInstallUpdate(
        updateInfo.downloadUrl,
        updateInfo.assetName || `Kurulum-Pro-Setup-${updateInfo.latestVersion}.exe`
      );
      if (res.ok) {
        onNotify('Güncelleme indirildi, kurulum sihirbazı başlatılıyor...');
      } else {
        onNotify(res.error || 'Güncelleme indirilemedi.');
        setInstallingSelf(false);
      }
    } catch {
      onNotify('Güncelleme sırasında hata oluştu.');
      setInstallingSelf(false);
    }
  }

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f5f5f7]">
            Güncellemeler
          </h1>
          <p className="text-sm text-[#a1a1a6] max-w-2xl">
            Bilgisayarınızdaki kurulu yazılımları Winget ile güncel tutun ve Kurulum Pro’nun yeni sürümlerini
            GitHub Releases üzerinden otomatik indirin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141416] hairline self-start">
          <button
            type="button"
            onClick={() => setSubTab('apps')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'apps'
                ? 'bg-[#252529] text-[#f5f5f7]'
                : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
            }`}
          >
            PC Uygulamaları
          </button>
          <button
            type="button"
            onClick={() => setSubTab('self')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap apple-press ${
              subTab === 'self'
                ? 'bg-[#252529] text-[#f5f5f7]'
                : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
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
              <div className="p-6 rounded-2xl bg-[#141416] hairline flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[#f5f5f7]">
                    Yüklü Uygulama Tarayıcısı (Winget)
                  </h2>
                  <p className="text-sm text-[#a1a1a6]">
                    Bilgisayarınızda kurulu olan programların güncel sürüm kontrolünü tek tıkla yapın.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={scanningApps || batchRunning}
                    onClick={handleScanUpgrades}
                    className="h-10 px-4 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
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
                    className="h-10 px-4 rounded-xl bg-[#252529] hover:bg-[#323237] disabled:opacity-50 text-[#f5f5f7] text-xs font-medium whitespace-nowrap apple-press"
                  >
                    Tümünü Güncelle
                  </button>
                </div>
              </div>

              {scanError && (
                <div className="p-4 rounded-2xl bg-[#251516] border border-[#ff453a]/30 text-sm text-[#ff847d] flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              {hasScanned && !scanError && upgrades.length === 0 && (
                <div className="py-14 px-6 rounded-2xl bg-[#141416] hairline text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-[#30d158] mx-auto" />
                  <p className="text-base font-medium text-[#f5f5f7]">Tüm uygulamalar güncel</p>
                  <p className="text-sm text-[#a1a1a6]">
                    Winget tarafından takip edilen yazılımlarınızda bekleyen güncelleme bulunmadı.
                  </p>
                </div>
              )}

              {upgrades.length > 0 && (
                <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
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
                        className="text-xs font-medium text-[#a1a1a6] hover:text-[#f5f5f7] whitespace-nowrap"
                      >
                        {selectedIds.length === upgrades.length ? 'Seçimi Kaldır' : 'Tümünü Seç'}
                      </button>
                      <button
                        type="button"
                        disabled={batchRunning || selectedIds.length === 0}
                        onClick={handleUpgradeSelected}
                        className="h-8 px-3.5 rounded-lg bg-[#30d158]/20 hover:bg-[#30d158]/30 disabled:opacity-40 text-[#5ee080] text-xs font-semibold whitespace-nowrap apple-press"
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
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#1a1a1e] transition-colors"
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
                                  : 'bg-[#252529] text-transparent hover:text-[#a1a1a6]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#f5f5f7] truncate">
                                {item.name}
                              </p>
                              <p className="text-xs text-[#76767d] truncate font-mono">
                                {item.id} ·{' '}
                                <span className="tabular-nums text-[#a1a1a6]">
                                  {item.currentVersion} →{' '}
                                  <span className="text-[#5ee080]">{item.availableVersion}</span>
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
                                className="h-8 px-3 rounded-lg bg-[#252529] hover:bg-[#323237] disabled:opacity-50 text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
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
            <section className="rounded-2xl bg-[#141416] hairline overflow-hidden">
              <div className="px-6 py-4 hairline-b space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">
                  Uygulama ve Windows Güncelleme Komutları
                </h2>
                <p className="text-xs text-[#a1a1a6]">
                  Kurulum Pro masaüstü (.exe) sürümünde güncellemeler doğrudan pencere içinden taranır ve kurulur.
                  Web önizlemesinde aşağıdaki komutları PowerShell’e kopyalayabilirsiniz.
                </p>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {WEB_UPDATE_COMMANDS.map((tool) => (
                  <div
                    key={tool.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#1a1a1e] transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-semibold text-[#f5f5f7]">{tool.title}</h3>
                      <p className="text-xs text-[#a1a1a6]">{tool.description}</p>
                      <p className="text-xs font-mono text-[#76767d] pt-1 break-all">{tool.command}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(tool.command, tool.title)}
                      className="h-9 px-3.5 rounded-xl bg-[#252529] hover:bg-[#323237] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-center apple-press"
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

      {/* Tab 2: Kurulum Pro Self-Update (GitHub Releases) */}
      {subTab === 'self' && (
        <div className="space-y-5 animate-view-enter">
          <form
            onSubmit={handleCheckSelfUpdate}
            className="p-6 rounded-2xl bg-[#141416] hairline space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[#f5f5f7]">
                  Kurulum Pro Otomatik Güncelleme Kaynağı
                </h2>
                <p className="text-xs text-[#a1a1a6]">
                  Mevcut sürüm: <strong className="font-mono text-[#f5f5f7]">v{appVersion}</strong> ·
                  GitHub deponuzu tanımladığınızda yeni sürümler doğrudan buradan indirilir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSaveAutoCheck(!autoCheck)}
                aria-pressed={autoCheck}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto apple-press ${
                  autoCheck
                    ? 'bg-[#30d158]/15 text-[#5ee080]'
                    : 'bg-[#0b0b0d] hairline text-[#a1a1a6]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Açılışta kontrol: {autoCheck ? 'Açık' : 'Kapalı'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder="kullanici/depo (örnek: recepturcan/kurulum-pro)"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#0b0b0d] hairline text-sm font-mono text-[#f5f5f7] placeholder:text-[#76767d] focus:border-[#0a84ff] focus:outline-none"
              />
              <button
                type="submit"
                disabled={checkingSelf || installingSelf}
                className="h-10 px-5 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 apple-press"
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
            <div className="p-4 rounded-2xl bg-[#251516] border border-[#ff453a]/30 text-sm text-[#ff847d] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{updateInfo.error}</span>
            </div>
          )}

          {updateInfo?.ok && !updateInfo.hasUpdate && (
            <div className="p-6 rounded-2xl bg-[#141416] hairline flex items-center gap-3.5">
              <CheckCircle2 className="w-6 h-6 text-[#30d158] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#f5f5f7]">Kurulum Pro güncel</p>
                <p className="text-xs text-[#a1a1a6] tabular-nums">
                  En son sürüm: v{updateInfo.latestVersion || updateInfo.currentVersion} (kurulu: v
                  {updateInfo.currentVersion})
                </p>
              </div>
            </div>
          )}

          {updateInfo?.ok && updateInfo.hasUpdate && (
            <section className="p-6 rounded-2xl bg-[#171c26] border border-[#0a84ff]/45 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#5eb0ff] tabular-nums">
                    Yeni sürüm hazır · v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                  </p>
                  <h3 className="text-lg font-semibold text-[#f5f5f7]">
                    {updateInfo.releaseName || `Kurulum Pro v${updateInfo.latestVersion}`}
                  </h3>
                  {updateInfo.assetName && (
                    <p className="text-xs font-mono text-[#a1a1a6]">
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
                      className="h-10 px-4 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
                    >
                      {installingSelf ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      {installingSelf ? 'İndiriliyor...' : 'İndir ve Güncelle'}
                    </button>
                  ) : (
                    updateInfo.htmlUrl && (
                      <a
                        href={updateInfo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 px-4 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press"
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
                  <div className="flex items-center justify-between text-xs text-[#d1d1d6] tabular-nums">
                    <span>
                      {progress.stage === 'downloading'
                        ? 'Kurulum dosyası indiriliyor...'
                        : progress.stage === 'verifying'
                          ? 'Dosya doğrulanıyor...'
                          : progress.stage === 'launching'
                            ? 'Kurulum sihirbazı başlatılıyor...'
                            : progress.message || 'Hata oluştu'}
                    </span>
                    <span>%{progress.percent}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0a84ff] transition-[width] duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {updateInfo.releaseNotes && (
                <pre className="p-4 rounded-xl bg-black/50 hairline text-xs font-sans text-[#d1d1d6] whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {updateInfo.releaseNotes}
                </pre>
              )}
            </section>
          )}

          {/* How to publish a new release */}
          <section className="p-6 rounded-2xl bg-[#0e0e10] hairline space-y-3">
            <h3 className="text-sm font-semibold text-[#f5f5f7]">
              Yeni Sürüm Nasıl Yayınlanır? (Ücretsiz GitHub Releases)
            </h3>
            <ol className="text-xs text-[#a1a1a6] leading-relaxed space-y-1.5 list-decimal list-inside">
              <li>
                <code className="font-mono text-[#d1d1d6]">package.json</code> içindeki{' '}
                <code className="font-mono text-[#d1d1d6]">version</code> değerini artırın (ör.{' '}
                <code className="font-mono text-[#d1d1d6]">1.2.0</code>).
              </li>
              <li>
                Değişiklikleri GitHub’a gönderin ve etiket oluşturun:{' '}
                <code className="font-mono text-[#d1d1d6]">git tag v1.2.0 &amp;&amp; git push --tags</code>
              </li>
              <li>
                GitHub Actions otomatik olarak <code className="font-mono text-[#d1d1d6]">Kurulum-Pro-Setup-1.2.0.exe</code>{' '}
                dosyasını derleyip <strong>Releases</strong> sayfasına yükler; tüm kurulu uygulamalarda güncelleme uyarısı görünür.
              </li>
            </ol>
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
