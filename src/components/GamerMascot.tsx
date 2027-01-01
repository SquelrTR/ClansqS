import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RefreshCw, X } from 'lucide-react';
import type { NavSection } from '../types';
import animePeekerImg from '../assets/images/anime_gamer_peeker_1798829082101.jpg';
import animeCatEarImg from '../assets/images/anime_esports_companion_1798829081612.jpg';
import animeOverclockImg from '../assets/images/anime_overclock_chibi_1798829082780.jpg';

export const GAMER_MASCOT_STORAGE_KEY = 'kurulum-pro:gamer-mascot:v1';

export type MascotId = 'lina' | 'mina' | 'sora';

interface MascotProfile {
  id: MascotId;
  name: string;
  role: string;
  image: string;
  alt: string;
}

export const MASCOT_PROFILES: Record<MascotId, MascotProfile> = {
  lina: {
    id: 'lina',
    name: 'Lina',
    role: 'Donanım & FPS Rehberi',
    image: animePeekerImg,
    alt: 'Kulaklıklı oyuncu anime karakteri Lina',
  },
  mina: {
    id: 'mina',
    name: 'Mina',
    role: 'Esports & Kütüphane',
    image: animeCatEarImg,
    alt: 'Oyun kolu tutan kedi kulaklı anime karakteri Mina',
  },
  sora: {
    id: 'sora',
    name: 'Sora',
    role: 'Overclock & Sistem',
    image: animeOverclockImg,
    alt: 'Holografik gözlüklü anime karakteri Sora',
  },
};

export interface GameQuote {
  mascot: MascotId;
  game: string;
  text: string;
}

type EdgePlacement = 'bottom-right' | 'side-right' | 'bottom-left';

export const SECTION_EDGE_PLACEMENT: Record<NavSection, EdgePlacement> = {
  overview: 'bottom-right',
  apps: 'bottom-right',
  drivers: 'bottom-left',
  checklist: 'bottom-right',
  system: 'side-right',
  performance: 'side-right',
  cleaner: 'bottom-left',
  maintenance: 'bottom-left',
  diagnostics: 'side-right',
  updates: 'bottom-left',
};

export const SECTION_GAME_QUOTES: Record<NavSection, GameQuote[]> = {
  overview: [
    {
      mascot: 'mina',
      game: 'Cyberpunk 2077',
      text: 'Yeni SSD, temiz format... Sanki sıfırdan Night City’ye iniş yaptık! Loadout’unu seçelim.',
    },
    {
      mascot: 'lina',
      game: 'Apex Legends',
      text: 'Lobide hazırız Kaptan! Profilini seç, eksik paketleri tek sırada drop’a gönder.',
    },
    {
      mascot: 'sora',
      game: 'Valorant',
      text: 'Ekran tertemiz, arka plan sıfır yük. Ranked öncesi tam kurulum vakti!',
    },
  ],
  apps: [
    {
      mascot: 'mina',
      game: 'Steam & Discord',
      text: 'Discord ve Steam olmadan bilgisayar mı açılır? Önce parti sohbetini kuralım!',
    },
    {
      mascot: 'sora',
      game: 'Minecraft',
      text: 'Envanter slotları boş kalmasın, ihtiyacın olan paketleri tek tıkla sıraya dizdim.',
    },
    {
      mascot: 'lina',
      game: 'League of Legends',
      text: 'LoL istemcisi kurulurken kahve molası serbest; Winget sırayı sessizce halleder.',
    },
  ],
  drivers: [
    {
      mascot: 'sora',
      game: 'GTA VI / DirectX',
      text: 'Visual C++ ve DirectX eksikken dev oyunlara girmeyelim, önce zırhımızı kuşan!',
    },
    {
      mascot: 'lina',
      game: 'Valorant',
      text: 'GPU sürücüsü güncel değilse smoke içi FPS 30’a çakılır, aman dikkat!',
    },
    {
      mascot: 'mina',
      game: 'Elden Ring',
      text: 'Boss savaşına eksik teçhizatla girilmez; Runtime paketleri bizim kalkanımız.',
    },
  ],
  checklist: [
    {
      mascot: 'mina',
      game: 'Elden Ring',
      text: 'Grace noktası neyse, format sonrası kontrol listesi de odur; hiçbir adımı atlama!',
    },
    {
      mascot: 'sora',
      game: 'The Witcher 3',
      text: 'Side quest’leri tamamla! 144 Hz ve XMP ayarı açılmadan gerçek endgame başlamaz.',
    },
    {
      mascot: 'lina',
      game: 'Steam Başarımları',
      text: '%100 platin kupa için birkaç kutucuk kaldı, hepsini yeşile boyayalım.',
    },
  ],
  system: [
    {
      mascot: 'sora',
      game: 'Cyberpunk 2077',
      text: 'Ray Tracing Ultra ayarlara bu RAM ve işlemci ne der dersin? Donanım karnen önünde!',
    },
    {
      mascot: 'lina',
      game: 'Counter-Strike 2',
      text: 'Son format tarihine baktım; sistemin taze mi yoksa yeni bir kurulum mu istiyor gör!',
    },
    {
      mascot: 'mina',
      game: 'Riot Vanguard',
      text: 'TPM 2.0 ve Secure Boot yeşil yanıyorsa anti-cheat kapıda hiç bekletmez.',
    },
  ],
  performance: [
    {
      mascot: 'sora',
      game: 'Counter-Strike 2',
      text: 'Mirage mid’e çıkarken 0.1% Low FPS düşmesin istiyorsan Oyun Modu ve Güç Planını aç!',
    },
    {
      mascot: 'lina',
      game: 'Valorant',
      text: 'Fare ivmesi kapalı, HAGS açık — artık flick shot kaçınca lag bahane değil!',
    },
    {
      mascot: 'mina',
      game: 'Overwatch 2',
      text: 'Maksimum FPS, sıfır input lag. Adeta hız iksiri içmiş gibiyiz!',
    },
  ],
  cleaner: [
    {
      mascot: 'lina',
      game: 'Online FPS',
      text: 'Ping 999 ms olunca suçu internete değil DNS’e atıyoruz — tek tıkla düzeltelim!',
    },
    {
      mascot: 'mina',
      game: 'Minecraft',
      text: 'Gereksiz önbellekler silinince disk yeni chunk açılmış gibi rahatlar.',
    },
    {
      mascot: 'sora',
      game: 'Dota 2',
      text: 'Paket kaybı sıfır, DNS tertemiz; Roshan savaşına ping avantajıyla gir!',
    },
  ],
  maintenance: [
    {
      mascot: 'mina',
      game: 'RPG Envanteri',
      text: 'Arka planda RAM kemiren gereksiz yazılımları envanterden atma vakti!',
    },
    {
      mascot: 'sora',
      game: 'Skyrim / Quick Save',
      text: 'Sürücü yedeği almak, zorlu boss öncesi Quick Save tuşuna basmak gibidir.',
    },
    {
      mascot: 'lina',
      game: 'Görev Yöneticisi',
      text: 'Oyun sırasında sessizce CPU yiyen fazlalıkları sessiz kaldırmayla temizle.',
    },
  ],
  diagnostics: [
    {
      mascot: 'sora',
      game: 'Aim Lab',
      text: '1000 Hz mouse mu aldın? Önce şuradaki polling ve switch testinden tam puan al!',
    },
    {
      mascot: 'lina',
      game: 'CS2 Flashbang',
      text: 'Ölü piksel avındayız! Tam ekran beyaz modda Flashbang yemiş gibi dikkatle bak.',
    },
    {
      mascot: 'mina',
      game: 'Tekken / Street Fighter',
      text: 'Anti-ghosting testinde kombolar aksıyor mu diye tüm tuşları aynı anda dene!',
    },
  ],
  updates: [
    {
      mascot: 'sora',
      game: 'Patch Notes',
      text: 'Yeni yama notları geldi! Buff alan uygulamalarını ve Kurulum Pro’yu güncel tut.',
    },
    {
      mascot: 'lina',
      game: 'Ranked Sezonu',
      text: 'Day-1 patch beklemek yok; otomatik güncelleme ile uygulama arka planda yenilenir.',
    },
    {
      mascot: 'mina',
      game: 'Battle Royale',
      text: 'Cephaneliğin tamamı son sürümdeyse maça herkesten önde başlarsın!',
    },
  ],
};

const MASCOT_REACTION_EVENT = 'kp-mascot-react';

export function dispatchGameReaction(game: string, text: string, mascot?: MascotId) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(MASCOT_REACTION_EVENT, {
      detail: { game, text, mascot },
    })
  );
}

const transparentImageCache = new Map<string, string>();

function processTransparentCutout(src: string): Promise<string> {
  if (transparentImageCache.has(src)) {
    return Promise.resolve(transparentImageCache.get(src)!);
  }
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(src);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const w = img.naturalWidth || 320;
        const h = img.naturalHeight || 320;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Sample corner pixels to detect the dark background tone
        const cornerSamples = [
          [2, 2],
          [w - 3, 2],
          [2, 8],
          [w - 3, 8],
        ];
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (const [cx, cy] of cornerSamples) {
          const idx = (cy * w + cx) * 4;
          bgR += data[idx];
          bgG += data[idx + 1];
          bgB += data[idx + 2];
        }
        bgR /= cornerSamples.length;
        bgG /= cornerSamples.length;
        bgB /= cornerSamples.length;

        // Alpha keying: transparentize pixels that match the dark background
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const dist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
          const maxBright = Math.max(r, g, b);

          if (dist < 42 || maxBright < 26) {
            data[i + 3] = 0;
          } else if (dist < 64 || maxBright < 46) {
            const factor = Math.min(1, Math.max(0, (dist - 42) / 22));
            data[i + 3] = Math.round(data[i + 3] * factor);
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const resultUrl = canvas.toDataURL('image/png');
        transparentImageCache.set(src, resultUrl);
        resolve(resultUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
  });
}

function useTransparentCutout(src: string): string {
  const [cutoutSrc, setCutoutSrc] = useState<string>(() => transparentImageCache.get(src) || src);

  useEffect(() => {
    let active = true;
    if (transparentImageCache.has(src)) {
      setCutoutSrc(transparentImageCache.get(src)!);
      return;
    }
    processTransparentCutout(src).then((url) => {
      if (active) {
        setCutoutSrc(url);
      }
    });
    return () => {
      active = false;
    };
  }, [src]);

  return cutoutSrc;
}

interface GamerEdgeCompanionProps {
  section: NavSection;
  enabled: boolean;
  sidebarCompact: boolean;
  avoidBottomRightHud?: boolean;
  onToggleEnabled: (next: boolean) => void;
}

export function GamerEdgeCompanion({
  section,
  enabled,
  sidebarCompact,
  avoidBottomRightHud = false,
  onToggleEnabled,
}: GamerEdgeCompanionProps) {
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [bubbleOpen, setBubbleOpen] = useState(true);
  const [portraitOk, setPortraitOk] = useState<Record<MascotId, boolean>>({
    lina: true,
    mina: true,
    sora: true,
  });
  const [reaction, setReaction] = useState<{
    key: number;
    game: string;
    text: string;
    mascot?: MascotId;
  } | null>(null);

  const quotes = SECTION_GAME_QUOTES[section] || SECTION_GAME_QUOTES.overview;

  // Pop in with a fresh section quote whenever page changes
  useEffect(() => {
    if (!enabled) return;
    setReaction(null);
    setQuoteIdx((prev) => (prev + 1) % quotes.length);
    setBubbleOpen(true);
  }, [section, enabled, quotes.length]);

  // Auto-fold speech bubble after 8.5s so the viewport stays airy while girl keeps peeking
  useEffect(() => {
    if (!enabled || !bubbleOpen) return;
    const timer = window.setTimeout(() => {
      setBubbleOpen(false);
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [enabled, bubbleOpen, section, quoteIdx, reaction]);

  // Listen to live gamer reactions dispatched from pages
  useEffect(() => {
    if (!enabled) return;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ game: string; text: string; mascot?: MascotId }>).detail;
      if (!detail?.text) return;
      setReaction({
        key: Date.now(),
        game: detail.game || 'Oyun Modu',
        text: detail.text,
        mascot: detail.mascot,
      });
      setBubbleOpen(true);
    };
    window.addEventListener(MASCOT_REACTION_EVENT, handler);
    return () => window.removeEventListener(MASCOT_REACTION_EVENT, handler);
  }, [enabled]);

  const activeQuote = useMemo(() => {
    const base = quotes[quoteIdx % quotes.length] || quotes[0];
    if (reaction) {
      return {
        mascot: reaction.mascot || base.mascot,
        game: reaction.game,
        text: reaction.text,
      };
    }
    return base;
  }, [quotes, quoteIdx, reaction]);

  const profile = MASCOT_PROFILES[activeQuote.mascot];
  const canRenderImg = portraitOk[profile.id];
  const cutoutImage = useTransparentCutout(profile.image);

  if (!enabled) return null;

  let placement: EdgePlacement = SECTION_EDGE_PLACEMENT[section] || 'bottom-right';
  if (avoidBottomRightHud && placement === 'bottom-right') {
    placement = 'bottom-left';
  }

  const isSideRight = placement === 'side-right';
  const isBottomLeft = placement === 'bottom-left';

  const containerPosClass = isSideRight
    ? avoidBottomRightHud
      ? 'right-0 bottom-32 flex-row-reverse items-end'
      : 'right-0 bottom-16 flex-row-reverse items-end'
    : isBottomLeft
      ? `bottom-0 ${sidebarCompact ? 'left-4 lg:left-[96px]' : 'left-4 lg:left-[284px]'} flex-row items-end`
      : 'bottom-0 right-5 flex-row-reverse items-end';

  const animClass = isSideRight ? 'animate-mascot-side' : 'animate-mascot-bottom';

  function handleNextQuote() {
    setReaction(null);
    setQuoteIdx((prev) => (prev + 1) % quotes.length);
    setBubbleOpen(true);
  }

  return (
    <aside
      key={`${section}-${placement}`}
      aria-label="Oyuncu maskot arkadaşı"
      className={`fixed z-[46] hidden md:flex gap-2.5 pointer-events-none select-none ${containerPosClass} ${animClass}`}
    >
      {/* Peeking Anime Girl Cutout with TRUE transparent background and soft holographic aura */}
      <div
        className={`relative pointer-events-auto group cursor-pointer shrink-0 transition-transform duration-300 ${
          bubbleOpen
            ? 'translate-y-0'
            : isSideRight
              ? 'translate-x-5 hover:translate-x-1'
              : 'translate-y-5 hover:translate-y-1'
        }`}
        onClick={() => {
          if (bubbleOpen) {
            handleNextQuote();
          } else {
            setBubbleOpen(true);
          }
        }}
        title={`${profile.name} (${activeQuote.game}) — Yeni gönderme için tıkla`}
      >
        <div
          className={`relative ${
            isSideRight ? 'w-[108px] h-[122px]' : 'w-[114px] h-[114px]'
          }`}
          style={{
            filter:
              'drop-shadow(0 10px 24px rgba(10, 132, 255, 0.42)) drop-shadow(0 4px 10px rgba(0, 0, 0, 0.8))',
          }}
        >
          {canRenderImg ? (
            <img
              src={cutoutImage}
              alt={profile.alt}
              referrerPolicy="no-referrer"
              onError={() =>
                setPortraitOk((prev) => ({
                  ...prev,
                  [profile.id]: false,
                }))
              }
              className={`w-full h-full object-contain object-bottom animate-mascot-float ${
                isSideRight ? '-rotate-3 scale-105' : ''
              }`}
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#141416] border border-white/10 flex items-center justify-center text-xs font-semibold text-[#409cff]">
              {profile.name}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Gaming Reference Bubble */}
      {bubbleOpen && (
        <div
          key={`${section}-${quoteIdx}-${reaction?.key ?? 'base'}`}
          className={`pointer-events-auto max-w-[272px] p-3.5 rounded-[20px] apple-vibrancy shadow-[0_24px_54px_-22px_rgba(0,0,0,0.95)] space-y-1.5 animate-mascot-bubble ${
            isSideRight ? 'mb-4 mr-1' : 'mb-3'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#98989d] truncate">
              <span className="text-[#f5f5f7] font-semibold">{profile.name}</span>
              <span aria-hidden="true"> · </span>
              <span className="text-[#409cff]">{activeQuote.game}</span>
            </p>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleNextQuote}
                title="Başka oyun göndermesi"
                aria-label="Başka oyun göndermesi göster"
                className="w-6 h-6 rounded-full hover:bg-white/[0.08] text-[#98989d] hover:text-[#f5f5f7] flex items-center justify-center transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setBubbleOpen(false)}
                title="Konuşmayı küçült"
                aria-label="Konuşma balonunu küçült"
                className="w-6 h-6 rounded-full hover:bg-white/[0.08] text-[#98989d] hover:text-[#f5f5f7] flex items-center justify-center transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleEnabled(false)}
                title="Maskotları gizle (Sol menüden tekrar açabilirsiniz)"
                aria-label="Oyuncu maskotlarını kapat"
                className="w-6 h-6 rounded-full hover:bg-[#ff453a]/15 text-[#636366] hover:text-[#ff453a] flex items-center justify-center transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#f5f5f7]">
            {activeQuote.text}
          </p>
        </div>
      )}
    </aside>
  );
}

interface InlineMascotPeekProps {
  mascot: MascotId;
  game: string;
  quote: string;
  enabled?: boolean;
  align?: 'bottom-right' | 'top-right';
}

export function InlineMascotPeek({
  mascot,
  game,
  quote,
  enabled = true,
  align = 'bottom-right',
}: InlineMascotPeekProps) {
  const [imgOk, setImgOk] = useState(true);
  const profile = MASCOT_PROFILES[mascot];
  const cutoutImage = useTransparentCutout(profile.image);

  if (!enabled || !imgOk) return null;

  return (
    <div
      className={`hidden xl:flex items-end gap-3 pointer-events-none select-none z-10 ${
        align === 'top-right' ? 'self-start' : 'self-end'
      }`}
    >
      <div className="max-w-[230px] text-right pb-2 space-y-0.5">
        <p className="text-[11px] font-medium text-[#409cff]">
          {profile.name} · {game}
        </p>
        <p className="text-xs text-[#98989d] leading-snug">{quote}</p>
      </div>
      <div
        className="relative w-20 h-20 shrink-0"
        style={{
          filter:
            'drop-shadow(0 8px 18px rgba(10, 132, 255, 0.35)) drop-shadow(0 3px 8px rgba(0, 0, 0, 0.7))',
        }}
      >
        <img
          src={cutoutImage}
          alt={profile.alt}
          referrerPolicy="no-referrer"
          onError={() => setImgOk(false)}
          className="w-full h-full object-contain object-bottom"
        />
      </div>
    </div>
  );
}
