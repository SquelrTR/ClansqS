import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Loader2, MonitorDown, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isDesktopApp } from '../utils/native';

interface PWAInstallButtonProps {
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

const WIN_RUN_COMMAND =
  '$z=Get-ChildItem "$env:USERPROFILE\\Downloads","$env:USERPROFILE\\Desktop" -Filter "Kurulum-Pro-Windows-EXE-Kit*.zip" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if(-not $z){Write-Host "ZIP bulunamadi"; return}; $d="$env:USERPROFILE\\Desktop\\Kurulum-Pro-Build"; Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue; Expand-Archive -LiteralPath $z.FullName -DestinationPath $d -Force; Get-ChildItem $d -Recurse | Unblock-File -ErrorAction SilentlyContinue; Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; & "$d\\Kurulum-Pro\\EXE-OLUSTUR.ps1"';

export function PWAInstallButton({ compact = false, onNotify }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled || isDesktopApp()) return null;

  async function handleBrowserInstall() {
    if (!isInstallable) return;
    const ok = await install();
    if (ok) {
      setShowGuide(false);
      if (onNotify) onNotify('Kurulum Pro masaüstü uygulaması olarak kuruldu.');
    }
  }

  async function handleDownloadKit() {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/Kurulum-Pro-Windows-EXE-Kit.zip');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Kurulum-Pro-Windows-EXE-Kit.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (onNotify) onNotify('Kurulum-Pro-Windows-EXE-Kit.zip indirildi.');
    } catch {
      if (onNotify) onNotify('Paket indirilemedi. Sayfayı yeni sekmede açıp tekrar deneyin.');
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleCopyBuildCmd() {
    try {
      await navigator.clipboard.writeText(WIN_RUN_COMMAND);
      setCopiedCmd(true);
      if (onNotify) onNotify('PowerShell komutu kopyalandı — Terminale yapıştırıp Enter’a basın.');
      window.setTimeout(() => setCopiedCmd(false), 2200);
    } catch {
      if (onNotify) onNotify('Kopyalama başarısız oldu.');
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          compact
            ? 'h-9 px-3.5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 apple-press'
            : 'w-full h-10 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press'
        }
      >
        <MonitorDown className="w-3.5 h-3.5 text-[#0a84ff]" />
        <span>{compact ? 'Kur' : 'Masaüstüne Kur'}</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-backdrop-fade"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[26px] kp-panel p-6 space-y-5 shadow-2xl animate-modal-enter">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 id="pwa-guide-title" className="text-lg font-semibold text-[#f5f5f7]">
                    Kurulum Pro’yu Masaüstüne Kur
                  </h3>
                  <p className="text-xs text-[#98989d]">
                    Windows kurulum kaynağını indirin veya tarayıcıdan hemen uygulama olarak ekleyin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Kapat"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#98989d] hover:text-white hover:bg-[#2c2c2e] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Windows EXE Source Kit Card */}
              <div className="p-4 rounded-2xl bg-[#141416] hairline space-y-3">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-semibold text-[#f5f5f7]">
                    Windows .exe Derleme Paketi (Kaynak ZIP)
                  </h4>
                  <p className="text-xs text-[#98989d] leading-relaxed">
                    Bu önizleme Linux üzerinde çalıştığından hazır <code className="font-mono text-[#f5f5f7]">.exe</code>{' '}
                    burada üretilemez. ZIP dosyasını indirin, sağ tıklayıp açmak yerine{' '}
                    <strong className="text-[#f5f5f7]">Win + X → Terminal (PowerShell)</strong> açın ve kopyaladığınız komutu yapıştırıp Enter’a basın;
                    pencere kapanmaz, ZIP’i otomatik çıkarır ve{' '}
                    <code className="font-mono text-[#f5f5f7]">Kurulum-Pro-Setup-1.3.0.exe</code> dosyasını oluşturur.
                  </p>
                </div>

                <pre className="px-3.5 py-2.5 rounded-xl bg-black hairline text-[11px] font-mono text-[#f5f5f7] overflow-x-auto whitespace-pre-wrap break-all max-h-24">
                  {WIN_RUN_COMMAND}
                </pre>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={downloadingZip}
                    onClick={handleDownloadKit}
                    className="flex-1 h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]"
                  >
                    {downloadingZip ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    {downloadingZip ? 'İndiriliyor...' : 'Kaynak Paketi İndir (.zip)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBuildCmd}
                    className="h-10 px-4 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 apple-press"
                  >
                    {copiedCmd ? (
                      <Check className="w-3.5 h-3.5 text-[#30d158]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCmd ? 'Kopyalandı' : 'Komutu Kopyala'}
                  </button>
                </div>
                <p className="text-[11px] text-[#636366]">
                  Daha kolayı: projeyi GitHub’a aktarıp <strong className="text-[#98989d]">Actions → Build Windows EXE Setup</strong> üzerinden hazır <code className="font-mono">.exe</code> indirebilirsiniz.
                </p>
              </div>

              {/* Instant Browser Install (PWA) Card */}
              <div className="p-4 rounded-2xl bg-[#141416] hairline space-y-3">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-[#f5f5f7]">
                    Tarayıcıdan Hemen Ekle (Hızlı)
                  </h4>
                  {isIOS ? (
                    <p className="text-xs text-[#98989d] leading-relaxed">
                      Safari araç çubuğundaki <strong className="text-[#f5f5f7]">Paylaş</strong> simgesine dokunun,
                      ardından <strong className="text-[#f5f5f7]">Ana Ekrana Ekle</strong> seçeneğini kullanın.
                    </p>
                  ) : (
                    <p className="text-xs text-[#98989d] leading-relaxed">
                      {isInstallable
                        ? 'Tek tıkla Kurulum Pro’yu çevrimdışı çalışan bağımsız masaüstü penceresi olarak kurun.'
                        : 'Önizleme penceresinde tarayıcı kurulum düğmesini gizleyebilir. Uygulamayı kendi yeni sekmesinde açıp Chrome/Edge adres çubuğundaki yükle simgesine tıklayın.'}
                    </p>
                  )}
                </div>

                {isInstallable && (
                  <button
                    type="button"
                    onClick={handleBrowserInstall}
                    className="w-full h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press"
                  >
                    <MonitorDown className="w-3.5 h-3.5" />
                    Tarayıcıda Şimdi Kur
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-10 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-[#f5f5f7] text-sm font-medium apple-press"
              >
                Kapat
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OfflineBanner() {
  const { isOnline } = usePWAInstall();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 left-5 z-50 px-4 py-2 rounded-full bg-[#241b0c] border border-[#ff9f0a]/40 text-[#ffd60a] text-xs font-medium inline-flex items-center gap-2 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Çevrimdışı mod · Önbellekteki sürüm kullanılıyor</span>
    </div>
  );
}
