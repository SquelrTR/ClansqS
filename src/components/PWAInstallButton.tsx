import { useState } from 'react';
import { MonitorDown, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isDesktopApp } from '../utils/native';

interface PWAInstallButtonProps {
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

export function PWAInstallButton({ compact = false, onNotify }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || isDesktopApp()) return null;

  async function handleClick() {
    if (isInstallable) {
      const ok = await install();
      if (ok && onNotify) onNotify('Kurulum Pro masaüstü uygulaması olarak kuruldu.');
      return;
    }
    setShowGuide(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'h-9 px-3 rounded-full bg-[#141416] hover:bg-[#1c1c1e] hairline text-[#d1d1d6] hover:text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 apple-press'
            : 'w-full h-9 px-3 rounded-xl bg-[#141416] hover:bg-[#1c1c1e] hairline text-[#d1d1d6] hover:text-white text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap apple-press'
        }
      >
        <MonitorDown className="w-3.5 h-3.5 text-[#a1a1a6]" />
        <span>{compact ? 'Uygulama' : 'Masaüstüne Kur'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-backdrop-fade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#141416] hairline p-6 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-start justify-between gap-3">
              <h3 id="pwa-guide-title" className="text-base font-semibold text-[#f5f5f7]">
                Masaüstü / Ana Ekrana Ekle
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Kapat"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#a1a1a6] hover:text-white hover:bg-[#252529]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-sm text-[#a1a1a6] leading-relaxed">
                Safari araç çubuğundaki <strong className="text-[#f5f5f7]">Paylaş</strong> simgesine dokunun,
                ardından <strong className="text-[#f5f5f7]">Ana Ekrana Ekle</strong> seçeneğini kullanın.
              </p>
            ) : (
              <p className="text-sm text-[#a1a1a6] leading-relaxed">
                Chrome veya Edge adres çubuğunun sağındaki{' '}
                <strong className="text-[#f5f5f7]">Kurulum Pro’yu yükle</strong> simgesine tıklayarak
                uygulamayı çevrimdışı çalışan bağımsız bir masaüstü penceresi olarak ekleyebilirsiniz.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-10 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] text-white text-sm font-medium apple-press"
            >
              Anladım
            </button>
          </div>
        </div>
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
      className="fixed bottom-5 left-5 z-50 px-3.5 py-2 rounded-full bg-[#2c2110] border border-[#ff9f0a]/40 text-[#ffb340] text-xs font-medium inline-flex items-center gap-2 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Çevrimdışı mod · Önbellekteki sürüm kullanılıyor</span>
    </div>
  );
}
