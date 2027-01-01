import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Loader2,
  MonitorDown,
  Play,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { CatalogItem, DnsPreset, OptimizationTweak } from '../types';
import { getNativeBridge } from '../utils/native';
import { buildPowerShellScript, triggerFileDownload } from '../utils/scripts';

interface RunStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'ok' | 'error';
  detail?: string;
}

interface ScriptDrawerProps {
  open: boolean;
  selectedItems: CatalogItem[];
  selectedTweaks: OptimizationTweak[];
  selectedDnsPreset: DnsPreset | null;
  backupJson: string;
  onClose: () => void;
  onRemoveItem: (id: string) => void;
  onRemoveTweak: (id: string) => void;
  onRemoveDns: () => void;
  onMarkInstalled: (id: string) => void;
  onClearAll: () => void;
  onNotify: (msg: string) => void;
}

export function ScriptDrawer({
  open,
  selectedItems,
  selectedTweaks,
  selectedDnsPreset,
  backupJson,
  onClose,
  onRemoveItem,
  onRemoveTweak,
  onRemoveDns,
  onMarkInstalled,
  onClearAll,
  onNotify,
}: ScriptDrawerProps) {
  const nativeBridge = getNativeBridge();
  const [openManualDrivers, setOpenManualDrivers] = useState(true);
  const [createRestorePoint, setCreateRestorePoint] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runSteps, setRunSteps] = useState<RunStep[]>([]);
  const [wingetMissing, setWingetMissing] = useState(false);
  const [installingWingetCli, setInstallingWingetCli] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRunning) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, isRunning]);

  const scriptText = useMemo(() => {
    return buildPowerShellScript(selectedItems, selectedTweaks, {
      openManualDrivers,
      dnsPreset: selectedDnsPreset,
    });
  }, [selectedItems, selectedTweaks, openManualDrivers, selectedDnsPreset]);

  if (!open) return null;

  const manualCount = selectedItems.filter((i) => !i.wingetId?.trim()).length;
  const totalSelected =
    selectedItems.length + selectedTweaks.length + (selectedDnsPreset ? 1 : 0);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopied(true);
      onNotify('PowerShell betiği panoya kopyalandı.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  function handleDownloadPowerShell() {
    triggerFileDownload('Kurulum-Pro.ps1', scriptText);
    onNotify('Kurulum-Pro.ps1 indirildi.');
  }

  function handleDownloadBackupJson() {
    triggerFileDownload(
      'kurulum-pro-yedek.json',
      backupJson,
      'application/json;charset=utf-8'
    );
    onNotify('kurulum-pro-yedek.json indirildi.');
  }

  async function handleOpenManualTabs() {
    const manualUrls = selectedItems.filter((i) => !i.wingetId?.trim());
    if (manualUrls.length === 0) return;

    if (nativeBridge) {
      for (const item of manualUrls) {
        await nativeBridge.openExternal(item.officialUrl);
      }
      onNotify(`${manualUrls.length} resmi site tarayıcıda açıldı.`);
      return;
    }

    let opened = 0;
    manualUrls.forEach((item) => {
      try {
        const parsed = new URL(item.officialUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
        const win = window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
        if (win) opened += 1;
      } catch {
        // Skip invalid URL
      }
    });
    if (opened < manualUrls.length) {
      onNotify(
        `Tarayıcı ${manualUrls.length - opened} sekmeyi engelledi. Açılır pencerelere izin verip tekrar deneyin.`
      );
    } else {
      onNotify(`${opened} resmi site yeni sekmede açıldı.`);
    }
  }

  function updateStep(id: string, patch: Partial<RunStep>) {
    setRunSteps((prev) => prev.map((step) => (step.id === id ? { ...step, ...patch } : step)));
  }

  async function handleRunNativeQueue() {
    if (!nativeBridge || isRunning || totalSelected === 0) return;

    const wingetItems = selectedItems.filter((i) => i.wingetId?.trim());
    const manualItems = openManualDrivers
      ? selectedItems.filter((i) => !i.wingetId?.trim())
      : [];

    const initialSteps: RunStep[] = [
      ...(createRestorePoint
        ? [{ id: 'restore-point', label: 'Sistem Geri Yükleme Noktası oluştur', status: 'pending' as const }]
        : []),
      ...wingetItems.map((item) => ({
        id: `item-${item.id}`,
        label: item.name,
        status: 'pending' as const,
      })),
      ...manualItems.map((item) => ({
        id: `manual-${item.id}`,
        label: `${item.name} (resmi site)`,
        status: 'pending' as const,
      })),
      ...(selectedDnsPreset
        ? [
            {
              id: `dns-${selectedDnsPreset.id}`,
              label: `DNS: ${selectedDnsPreset.name}`,
              status: 'pending' as const,
            },
          ]
        : []),
      ...selectedTweaks.map((tweak) => ({
        id: `tweak-${tweak.id}`,
        label: tweak.title,
        status: 'pending' as const,
      })),
    ];

    setRunSteps(initialSteps);
    setWingetMissing(false);
    setIsRunning(true);
    let okCount = 0;
    let errCount = 0;

    try {
      if (createRestorePoint) {
        updateStep('restore-point', { status: 'running' });
        const res = await nativeBridge.runPowerShell(
          `Checkpoint-Computer -Description "Kurulum Pro" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop`
        );
        if (res.ok) {
          okCount += 1;
          updateStep('restore-point', { status: 'ok', detail: 'Oluşturuldu' });
        } else {
          errCount += 1;
          updateStep('restore-point', {
            status: 'error',
            detail: (res.stderr || 'Oluşturulamadı (sistem koruması kapalı olabilir)').slice(0, 80),
          });
        }
      }

      for (const item of wingetItems) {
        const stepId = `item-${item.id}`;
        updateStep(stepId, { status: 'running' });
        const res = await nativeBridge.installWinget(item.wingetId!.trim());
        if (res.ok) {
          okCount += 1;
          onMarkInstalled(item.id);
          updateStep(stepId, { status: 'ok', detail: 'Kuruldu' });
        } else {
          errCount += 1;
          const msg = res.stderr || res.stdout || `Kod ${res.code}`;
          if (res.wingetMissing || /ENOENT|bulunamadı|devre dışı/i.test(msg)) {
            setWingetMissing(true);
          }
          updateStep(stepId, {
            status: 'error',
            detail: msg.slice(0, 80),
          });
        }
      }

      for (const item of manualItems) {
        const stepId = `manual-${item.id}`;
        updateStep(stepId, { status: 'running' });
        const res = await nativeBridge.openExternal(item.officialUrl);
        if (res.ok) {
          okCount += 1;
          updateStep(stepId, { status: 'ok', detail: 'Tarayıcıda açıldı' });
        } else {
          errCount += 1;
          updateStep(stepId, { status: 'error', detail: res.error || 'Açılamadı' });
        }
      }

      if (selectedDnsPreset) {
        const stepId = `dns-${selectedDnsPreset.id}`;
        updateStep(stepId, { status: 'running' });
        const res = await nativeBridge.runPowerShell(selectedDnsPreset.powershellCommand);
        if (res.ok) {
          okCount += 1;
          updateStep(stepId, { status: 'ok', detail: 'Uygulandı' });
        } else {
          errCount += 1;
          updateStep(stepId, {
            status: 'error',
            detail: (res.stderr || res.stdout || `Kod ${res.code}`).slice(0, 80),
          });
        }
      }

      for (const tweak of selectedTweaks) {
        const stepId = `tweak-${tweak.id}`;
        updateStep(stepId, { status: 'running' });
        const res = await nativeBridge.runPowerShell(tweak.powershellCommand);
        if (res.ok) {
          okCount += 1;
          updateStep(stepId, { status: 'ok', detail: 'Uygulandı' });
        } else {
          errCount += 1;
          updateStep(stepId, {
            status: 'error',
            detail: (res.stderr || res.stdout || `Kod ${res.code}`).slice(0, 80),
          });
        }
      }

      onNotify(
        errCount === 0
          ? `Kurulum tamamlandı (${okCount} başarılı).`
          : `Tamamlandı: ${okCount} başarılı, ${errCount} hata.`
      );
    } finally {
      setIsRunning(false);
    }
  }

  async function handleInstallWingetCli() {
    if (!nativeBridge || installingWingetCli) return;
    setInstallingWingetCli(true);
    try {
      const res = await nativeBridge.installWingetCli();
      if (res.ok) {
        setWingetMissing(false);
        onNotify('Winget kuruldu! Şimdi "Seçili Paketleri Şimdi Kur" butonuna tekrar basın.');
      } else {
        onNotify(res.error || 'Winget otomatik kurulamadı.');
      }
    } finally {
      setInstallingWingetCli(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md animate-backdrop-fade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isRunning) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="script-drawer-title"
    >
      <div className="w-full max-w-xl h-full bg-[#0a0a0c] hairline-l flex flex-col animate-drawer-enter shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 hairline-b shrink-0">
          <div>
            <h2 id="script-drawer-title" className="text-lg font-semibold text-[#f5f5f7]">
              Kurulum Paketi
            </h2>
            <p className="text-xs text-[#98989d] mt-0.5 tabular-nums">
              {selectedItems.length} paket · {selectedTweaks.length} ayar
              {selectedDnsPreset ? ` · ${selectedDnsPreset.name} DNS` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#98989d] hover:text-white hover:bg-[#2c2c2e] disabled:opacity-40 apple-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {totalSelected === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-base font-medium text-[#f5f5f7]">Paketiniz henüz boş</p>
              <p className="text-sm text-[#98989d] max-w-xs mx-auto">
                Uygulamalar, sürücüler veya temizlik sekmelerinden öğe seçerek kurulum paketinizi oluşturun.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop vs Web Setup Info */}
              {nativeBridge ? (
                <div className="p-4 rounded-[22px] kp-panel space-y-2.5">
                  <p className="text-sm font-semibold text-[#f5f5f7]">
                    Doğrudan Windows Kurulumu
                  </p>
                  <p className="text-xs text-[#98989d] leading-relaxed">
                    Kurulum Pro masaüstü uygulamasındasınız. Seçili uygulamalar Winget ile sessizce kurulur,
                    temizlik ve DNS ayarları doğrudan uygulanır.
                  </p>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => setCreateRestorePoint((v) => !v)}
                    aria-pressed={createRestorePoint}
                    className={`w-full mt-1 px-4 py-2 rounded-full text-xs font-medium flex items-center justify-between transition-colors apple-press disabled:opacity-50 ${
                      createRestorePoint
                        ? 'bg-[#30d158]/15 border border-[#30d158]/30 text-[#30d158]'
                        : 'bg-[#141416] hairline text-[#98989d]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Kurulum öncesi Geri Yükleme Noktası oluştur
                    </span>
                    <span>{createRestorePoint ? 'Açık' : 'Kapalı'}</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-[22px] kp-panel space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#f5f5f7]">
                    <MonitorDown className="w-4 h-4 text-[#0a84ff] shrink-0" />
                    Windows Masaüstü Uygulaması (.exe)
                  </div>
                  <p className="text-xs text-[#98989d] leading-relaxed">
                    Bu arayüzün birebir masaüstü sürümü <strong className="text-[#f5f5f7]">Kurulum-Pro-Setup-1.3.0.exe</strong>{' '}
                    (Türkçe kurulum sihirbazı) ve <strong className="text-[#f5f5f7]">Kurulum-Pro-Portable-1.3.0.exe</strong>{' '}
                    (kurulumsuz) olarak derlenmeye hazır. GitHub Actions iş akışı veya Windows’ta tek komutla `.exe` üretip
                    tüm paketleri pencere içinden doğrudan kurabilirsiniz.
                  </p>
                  <p className="text-[11px] text-[#636366] leading-relaxed font-mono">
                    npm run desktop:build:win  ·  DESKTOP-EXE-REHBERI.md
                  </p>
                </div>
              )}

              {/* Winget Missing Helper */}
              {nativeBridge && wingetMissing && (
                <div className="p-4 rounded-[22px] bg-[#2a1215] border border-[#ff453a]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-modal-enter">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-[#ff9b95]">
                      Winget (Uygulama Yükleyicisi) bulunamadı
                    </p>
                    <p className="text-[11px] text-[#d1c7c7]">
                      Kurulum Pro resmi Winget paketini otomatik kurup paketleri yüklemeye devam edebilir.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={installingWingetCli || isRunning}
                    onClick={handleInstallWingetCli}
                    className="h-8 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto apple-press"
                  >
                    {installingWingetCli ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    {installingWingetCli ? 'Kuruluyor...' : 'Winget’i Otomatik Kur'}
                  </button>
                </div>
              )}

              {/* Live Native Execution Log */}
              {runSteps.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-xs font-medium text-[#98989d]">Kurulum İlerlemesi</span>
                  <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#141416] hairline overflow-hidden max-h-64 overflow-y-auto">
                    {runSteps.map((step) => (
                      <div
                        key={step.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {step.status === 'running' && (
                            <Loader2 className="w-3.5 h-3.5 text-[#0a84ff] animate-spin shrink-0" />
                          )}
                          {step.status === 'ok' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#30d158] shrink-0" />
                          )}
                          {step.status === 'error' && (
                            <AlertCircle className="w-3.5 h-3.5 text-[#ff453a] shrink-0" />
                          )}
                          {step.status === 'pending' && (
                            <span className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0" />
                          )}
                          <span className="text-[#f5f5f7] truncate">{step.label}</span>
                        </div>
                        <span
                          className={`shrink-0 truncate max-w-[160px] ${
                            step.status === 'ok'
                              ? 'text-[#30d158]'
                              : step.status === 'error'
                                ? 'text-[#ff453a]'
                                : 'text-[#636366]'
                          }`}
                        >
                          {step.detail ||
                            (step.status === 'running'
                              ? 'Çalışıyor...'
                              : step.status === 'pending'
                                ? 'Bekliyor'
                                : '')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Items List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#98989d]">Seçili Öğeler</span>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={onClearAll}
                    className="inline-flex items-center gap-1.5 text-xs text-[#ff453a] hover:text-[#ff6961] disabled:opacity-40 apple-press"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Tümünü Temizle
                  </button>
                </div>

                <div className="divide-y divide-white/[0.06] rounded-2xl kp-panel overflow-hidden">
                  {selectedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#f5f5f7] truncate">{item.name}</p>
                        <p className="text-xs text-[#636366] truncate">
                          {item.kind === 'driver' ? 'Sürücü' : 'Uygulama'} ·{' '}
                          {item.wingetId ? `Winget: ${item.wingetId}` : 'Resmi site bağlantısı'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`${item.name} çıkar`}
                        className="p-1.5 rounded-full text-[#636366] hover:text-white hover:bg-[#2c2c2e] disabled:opacity-40 shrink-0 apple-press"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {selectedDnsPreset && (
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.03] transition-colors">
                      <div className="min-w-0">
                        <p className="font-medium text-[#f5f5f7] truncate">
                          DNS: {selectedDnsPreset.name}
                        </p>
                        <p className="text-xs text-[#636366] truncate font-mono">
                          {selectedDnsPreset.primary} · {selectedDnsPreset.secondary}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={onRemoveDns}
                        aria-label="DNS ayarını çıkar"
                        className="p-1.5 rounded-full text-[#636366] hover:text-white hover:bg-[#2c2c2e] disabled:opacity-40 shrink-0 apple-press"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {selectedTweaks.map((tweak) => (
                    <div
                      key={tweak.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#f5f5f7] truncate">{tweak.title}</p>
                        <p className="text-xs text-[#636366] truncate">
                          {tweak.group} · PowerShell ayarı
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => onRemoveTweak(tweak.id)}
                        aria-label={`${tweak.title} çıkar`}
                        className="p-1.5 rounded-full text-[#636366] hover:text-white hover:bg-[#2c2c2e] disabled:opacity-40 shrink-0 apple-press"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {manualCount > 0 && (
                <div className="flex items-center justify-between gap-4 py-3 px-4 rounded-2xl bg-[#141416] hairline">
                  <div className="text-xs text-[#98989d]">
                    <p className="text-[#f5f5f7] font-medium mb-0.5 tabular-nums">
                      {manualCount} öğe resmi site bağlantısı içeriyor
                    </p>
                    <p>Kurulumda bu resmi indirme sayfaları tarayıcıda açılır.</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => setOpenManualDrivers((v) => !v)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap apple-press disabled:opacity-50 ${
                        openManualDrivers
                          ? 'bg-[#0a84ff]/20 text-[#409cff]'
                          : 'bg-[#2c2c2e] text-[#98989d]'
                      }`}
                    >
                      {openManualDrivers ? 'Dahil' : 'Hariç'}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenManualTabs}
                      className="h-8 px-3.5 rounded-full text-xs font-medium text-[#f5f5f7] bg-[#2c2c2e] hover:bg-[#3a3a3c] inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                      title="Resmi siteleri şimdi aç"
                    >
                      Hepsini Aç
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Script Preview */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#98989d]">
                    PowerShell Betik Önizlemesi (.ps1)
                  </span>
                </div>

                <pre className="p-4 rounded-2xl bg-black hairline text-[12px] leading-relaxed font-mono text-[#f5f5f7] overflow-x-auto max-h-56">
                  {scriptText}
                </pre>
              </div>
            </>
          )}
        </div>

        {/* Action Footer */}
        <div className="px-6 py-4 hairline-t bg-black space-y-2.5 shrink-0">
          {nativeBridge ? (
            <button
              type="button"
              disabled={totalSelected === 0 || isRunning}
              onClick={handleRunNativeQueue}
              className="w-full h-11 px-5 rounded-full text-sm font-semibold bg-[#0a84ff] hover:bg-[#409cff] text-white disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press shadow-[0_10px_24px_-10px_rgba(10,132,255,0.8)]"
            >
              {isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {isRunning ? 'Kurulum Sürüyor...' : 'Seçili Paketleri Şimdi Kur'}
            </button>
          ) : (
            <button
              type="button"
              disabled={totalSelected === 0}
              onClick={handleDownloadPowerShell}
              className="w-full h-11 px-5 rounded-full text-sm font-semibold bg-[#0a84ff] hover:bg-[#409cff] text-white disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press shadow-[0_10px_24px_-10px_rgba(10,132,255,0.8)]"
            >
              <Download className="w-4 h-4" />
              PowerShell Betiği İndir (.ps1)
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={totalSelected === 0}
              onClick={handleCopy}
              className="h-9 px-4 rounded-full text-xs font-medium bg-[#1c1c1e] hover:bg-[#2c2c2e] text-[#f5f5f7] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#30d158]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Kopyalandı' : 'Betiği Kopyala'}
            </button>
            {nativeBridge ? (
              <button
                type="button"
                disabled={totalSelected === 0}
                onClick={handleDownloadPowerShell}
                className="h-9 px-4 rounded-full text-xs font-medium bg-[#1c1c1e] hover:bg-[#2c2c2e] text-[#f5f5f7] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press"
              >
                <Download className="w-3.5 h-3.5" />
                .ps1 Dışa Aktar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDownloadBackupJson}
                className="h-9 px-4 rounded-full text-xs font-medium bg-[#1c1c1e] hover:bg-[#2c2c2e] text-[#f5f5f7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press"
              >
                <FileJson className="w-3.5 h-3.5" />
                Liste Yedeği (.json)
              </button>
            )}
          </div>
          {!nativeBridge && (
            <p className="text-[11px] text-[#636366] text-center">
              Bu web önizlemesi Linux ortamında çalıştığı için .exe derlemesi GitHub Actions veya Windows üzerinden yapılır.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
