import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Keyboard,
  Maximize2,
  MousePointerClick,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';

type TestTab = 'display' | 'keyboard' | 'mouse' | 'audio';

const PIXEL_COLORS = [
  { name: 'Saf Siyah', bg: '#000000' },
  { name: 'Saf Beyaz', bg: '#ffffff' },
  { name: 'Kırmızı', bg: '#ff0000' },
  { name: 'Yeşil', bg: '#00ff00' },
  { name: 'Mavi', bg: '#0000ff' },
  { name: 'Nötr Gri (%50)', bg: '#808080' },
  { name: 'Gri Tonlama', bg: 'linear-gradient(90deg, #000000 0%, #808080 50%, #ffffff 100%)' },
];

const KEY_ROWS: { code: string; label: string; wide?: string }[][] = [
  [
    { code: 'Escape', label: 'Esc' },
    { code: 'F1', label: 'F1' },
    { code: 'F2', label: 'F2' },
    { code: 'F3', label: 'F3' },
    { code: 'F4', label: 'F4' },
    { code: 'F5', label: 'F5' },
    { code: 'F6', label: 'F6' },
    { code: 'F7', label: 'F7' },
    { code: 'F8', label: 'F8' },
    { code: 'F9', label: 'F9' },
    { code: 'F10', label: 'F10' },
    { code: 'F11', label: 'F11' },
    { code: 'F12', label: 'F12' },
  ],
  [
    { code: 'Backquote', label: '"' },
    { code: 'Digit1', label: '1' },
    { code: 'Digit2', label: '2' },
    { code: 'Digit3', label: '3' },
    { code: 'Digit4', label: '4' },
    { code: 'Digit5', label: '5' },
    { code: 'Digit6', label: '6' },
    { code: 'Digit7', label: '7' },
    { code: 'Digit8', label: '8' },
    { code: 'Digit9', label: '9' },
    { code: 'Digit0', label: '0' },
    { code: 'Minus', label: '*' },
    { code: 'Equal', label: '-' },
    { code: 'Backspace', label: 'Sil', wide: 'flex-[1.8]' },
  ],
  [
    { code: 'Tab', label: 'Tab', wide: 'flex-[1.4]' },
    { code: 'KeyQ', label: 'Q' },
    { code: 'KeyW', label: 'W' },
    { code: 'KeyE', label: 'E' },
    { code: 'KeyR', label: 'R' },
    { code: 'KeyT', label: 'T' },
    { code: 'KeyY', label: 'Y' },
    { code: 'KeyU', label: 'U' },
    { code: 'KeyI', label: 'I' },
    { code: 'KeyO', label: 'O' },
    { code: 'KeyP', label: 'P' },
    { code: 'BracketLeft', label: 'Ğ' },
    { code: 'BracketRight', label: 'Ü' },
    { code: 'Enter', label: 'Enter', wide: 'flex-[1.6]' },
  ],
  [
    { code: 'CapsLock', label: 'Caps', wide: 'flex-[1.6]' },
    { code: 'KeyA', label: 'A' },
    { code: 'KeyS', label: 'S' },
    { code: 'KeyD', label: 'D' },
    { code: 'KeyF', label: 'F' },
    { code: 'KeyG', label: 'G' },
    { code: 'KeyH', label: 'H' },
    { code: 'KeyJ', label: 'J' },
    { code: 'KeyK', label: 'K' },
    { code: 'KeyL', label: 'L' },
    { code: 'Semicolon', label: 'Ş' },
    { code: 'Quote', label: 'İ' },
    { code: 'Backslash', label: ',' },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', wide: 'flex-[2]' },
    { code: 'KeyZ', label: 'Z' },
    { code: 'KeyX', label: 'X' },
    { code: 'KeyC', label: 'C' },
    { code: 'KeyV', label: 'V' },
    { code: 'KeyB', label: 'B' },
    { code: 'KeyN', label: 'N' },
    { code: 'KeyM', label: 'M' },
    { code: 'Comma', label: 'Ö' },
    { code: 'Period', label: 'Ç' },
    { code: 'Slash', label: '.' },
    { code: 'ShiftRight', label: 'Shift', wide: 'flex-[2]' },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', wide: 'flex-[1.3]' },
    { code: 'MetaLeft', label: 'Win', wide: 'flex-[1.2]' },
    { code: 'AltLeft', label: 'Alt', wide: 'flex-[1.2]' },
    { code: 'Space', label: 'Boşluk', wide: 'flex-[5]' },
    { code: 'AltRight', label: 'AltGr', wide: 'flex-[1.2]' },
    { code: 'ControlRight', label: 'Ctrl', wide: 'flex-[1.3]' },
    { code: 'ArrowLeft', label: '←' },
    { code: 'ArrowUp', label: '↑' },
    { code: 'ArrowDown', label: '↓' },
    { code: 'ArrowRight', label: '→' },
  ],
];

export function DiagnosticsView() {
  const [tab, setTab] = useState<TestTab>('display');

  // Display dead-pixel test
  const [fullscreenIdx, setFullscreenIdx] = useState<number | null>(null);

  // Keyboard test
  const [pressedCodes, setPressedCodes] = useState<string[]>([]);
  const [activeCodes, setActiveCodes] = useState<string[]>([]);
  const [lastKey, setLastKey] = useState<{ key: string; code: string } | null>(null);

  // Mouse test
  const [mouseHz, setMouseHz] = useState(0);
  const [peakMouseHz, setPeakMouseHz] = useState(0);
  const [clicks, setClicks] = useState({ left: 0, middle: 0, right: 0, doubleFast: 0 });
  const moveTimesRef = useRef<number[]>([]);
  const lastLeftClickRef = useRef<number>(0);

  // Audio test
  const [playingChannel, setPlayingChannel] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscStopTimerRef = useRef<number | null>(null);

  // Dead pixel keyboard nav
  useEffect(() => {
    if (fullscreenIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenIdx(null);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setFullscreenIdx((i) => (i === null ? 0 : (i + 1) % PIXEL_COLORS.length));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFullscreenIdx((i) =>
          i === null ? 0 : (i - 1 + PIXEL_COLORS.length) % PIXEL_COLORS.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenIdx]);

  // Keyboard test listeners
  useEffect(() => {
    if (tab !== 'keyboard') return;
    const onDown = (e: KeyboardEvent) => {
      if (
        ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F3', 'F5'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
      setLastKey({ key: e.key === ' ' ? 'Space' : e.key, code: e.code });
      setActiveCodes((prev) => (prev.includes(e.code) ? prev : [...prev, e.code]));
      setPressedCodes((prev) => (prev.includes(e.code) ? prev : [...prev, e.code]));
    };
    const onUp = (e: KeyboardEvent) => {
      setActiveCodes((prev) => prev.filter((c) => c !== e.code));
    };
    const onBlur = () => setActiveCodes([]);

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [tab]);

  // Clean up AudioContext on unmount
  useEffect(() => {
    return () => {
      if (oscStopTimerRef.current) window.clearTimeout(oscStopTimerRef.current);
      audioCtxRef.current?.close().catch(() => undefined);
    };
  }, []);

  function startPixelTest(idx: number) {
    setFullscreenIdx(idx);
    try {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } catch {
      // Ignore fullscreen denial in iframes
    }
  }

  function exitPixelTest() {
    setFullscreenIdx(null);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }

  function handleMouseMove() {
    const now = performance.now();
    const list = moveTimesRef.current;
    list.push(now);
    const cutoff = now - 400;
    while (list.length > 0 && list[0] < cutoff) list.shift();
    if (list.length >= 2) {
      const span = (list[list.length - 1] - list[0]) / 1000;
      if (span > 0.05) {
        const hz = Math.round((list.length - 1) / span);
        setMouseHz(hz);
        setPeakMouseHz((p) => (hz > p ? hz : p));
      }
    }
  }

  function handleMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    if (e.button === 0) {
      const now = performance.now();
      const delta = now - lastLeftClickRef.current;
      lastLeftClickRef.current = now;
      setClicks((c) => ({
        ...c,
        left: c.left + 1,
        doubleFast: delta > 0 && delta < 85 ? c.doubleFast + 1 : c.doubleFast,
      }));
    } else if (e.button === 1) {
      setClicks((c) => ({ ...c, middle: c.middle + 1 }));
    } else if (e.button === 2) {
      setClicks((c) => ({ ...c, right: c.right + 1 }));
    }
  }

  function stopAudio() {
    if (oscStopTimerRef.current) {
      window.clearTimeout(oscStopTimerRef.current);
      oscStopTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setPlayingChannel(null);
  }

  function playTone(mode: 'left' | 'right' | 'center' | 'sweep') {
    stopAudio();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();

    osc.type = 'sine';
    if (mode === 'sweep') {
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 1.8);
      panner.pan.value = 0;
    } else if (mode === 'left') {
      osc.frequency.value = 440;
      panner.pan.value = -1;
    } else if (mode === 'right') {
      osc.frequency.value = 523.25;
      panner.pan.value = 1;
    } else {
      osc.frequency.value = 480;
      panner.pan.value = 0;
    }

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.05);
    const dur = mode === 'sweep' ? 1.9 : 1.1;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
    setPlayingChannel(mode);

    oscStopTimerRef.current = window.setTimeout(() => {
      stopAudio();
    }, (dur + 0.1) * 1000);
  }

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f5f5f7]">
            Donanım ve Ekran Testleri
          </h1>
          <p className="text-sm text-[#a1a1a6] max-w-2xl">
            Yeni kurulum veya monitör/ekipman değişimi sonrası ölü piksel, klavye, fare tepki hızı ve stereo ses çıkışlarını doğrudan tarayıcıda test edin.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141416] hairline self-start overflow-x-auto max-w-full">
          {[
            { id: 'display' as const, label: 'Ekran', icon: Maximize2 },
            { id: 'keyboard' as const, label: 'Klavye', icon: Keyboard },
            { id: 'mouse' as const, label: 'Fare', icon: MousePointerClick },
            { id: 'audio' as const, label: 'Ses', icon: Volume2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press ${
                  tab === item.id
                    ? 'bg-[#252529] text-[#f5f5f7]'
                    : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* DISPLAY / DEAD PIXEL */}
      {tab === 'display' && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl bg-[#141416] hairline space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">Ölü Piksel ve Işık Sızması Testi</h2>
                <p className="text-sm text-[#a1a1a6]">
                  Bir renge tıklayarak tam ekran testini başlatın. Ekrana tıklayarak veya ok tuşlarıyla renk değiştirin, <span className="font-mono text-[#f5f5f7]">Esc</span> ile çıkın.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startPixelTest(0)}
                className="h-10 px-4 rounded-xl bg-[#0a84ff] hover:bg-[#3399ff] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto apple-press"
              >
                <Maximize2 className="w-4 h-4" />
                Testi Başlat
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2">
              {PIXEL_COLORS.map((swatch, idx) => (
                <button
                  key={swatch.name}
                  type="button"
                  onClick={() => startPixelTest(idx)}
                  className="group text-left space-y-2 apple-press"
                >
                  <div
                    className="h-20 rounded-xl hairline transition-transform group-hover:scale-[1.03]"
                    style={{ background: swatch.bg }}
                  />
                  <p className="text-xs text-[#a1a1a6] group-hover:text-[#f5f5f7] truncate">
                    {swatch.name}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* KEYBOARD TEST */}
      {tab === 'keyboard' && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl bg-[#141416] hairline space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">Canlı Klavye Tuş Testi</h2>
                <p className="text-sm text-[#a1a1a6]">
                  {lastKey ? (
                    <>
                      Son basılan tuş: <span className="font-mono text-[#f5f5f7]">{lastKey.key}</span> ({lastKey.code}) · Test edilen:{' '}
                      <span className="tabular-nums text-[#30d158]">{pressedCodes.length}</span>
                    </>
                  ) : (
                    'Klavyenizde herhangi bir tuşa basarak çalışıp çalışmadığını test edin.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPressedCodes([]);
                  setActiveCodes([]);
                  setLastKey(null);
                }}
                className="h-9 px-3.5 rounded-xl bg-[#252529] hover:bg-[#323237] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto apple-press"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Sıfırla
              </button>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px] space-y-1.5">
                {KEY_ROWS.map((row, rIdx) => (
                  <div key={rIdx} className="flex items-center gap-1.5">
                    {row.map((k) => {
                      const isActive = activeCodes.includes(k.code);
                      const wasPressed = pressedCodes.includes(k.code);
                      return (
                        <div
                          key={k.code}
                          className={`h-11 px-2 rounded-lg text-xs font-medium flex items-center justify-center select-none transition-colors duration-100 ${
                            k.wide ?? 'flex-1'
                          } ${
                            isActive
                              ? 'bg-[#0a84ff] text-white'
                              : wasPressed
                                ? 'bg-[#1c3323] border border-[#30d158]/40 text-[#5ee080]'
                                : 'bg-[#0b0b0d] hairline text-[#a1a1a6]'
                          }`}
                        >
                          {k.label}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOUSE TEST */}
      {tab === 'mouse' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#141416] hairline">
              <p className="text-xs text-[#a1a1a6]">Anlık Polling Hızı</p>
              <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums mt-1">{mouseHz} Hz</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#141416] hairline">
              <p className="text-xs text-[#a1a1a6]">En Yüksek Değer</p>
              <p className="text-2xl font-semibold text-[#0a84ff] tabular-nums mt-1">{peakMouseHz} Hz</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#141416] hairline">
              <p className="text-xs text-[#a1a1a6]">Sol / Orta / Sağ Tık</p>
              <p className="text-xl font-semibold text-[#f5f5f7] tabular-nums mt-1.5">
                {clicks.left} · {clicks.middle} · {clicks.right}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-[#141416] hairline">
              <p className="text-xs text-[#a1a1a6]">Şüpheli Çift Tık (&lt;85ms)</p>
              <p
                className={`text-2xl font-semibold tabular-nums mt-1 ${
                  clicks.doubleFast > 0 ? 'text-[#ff9f0a]' : 'text-[#30d158]'
                }`}
              >
                {clicks.doubleFast}
              </p>
            </div>
          </div>

          <div
            onMouseMove={handleMouseMove}
            onMouseDown={handleMouseDown}
            onContextMenu={(e) => e.preventDefault()}
            className="h-64 rounded-2xl bg-[#0b0b0d] hairline flex flex-col items-center justify-center text-center px-6 select-none cursor-crosshair transition-colors hover:bg-[#101014]"
          >
            <p className="text-base font-medium text-[#f5f5f7]">
              Fareyi bu alanda hızlıca daire çizerek hareket ettirin
            </p>
            <p className="text-xs text-[#76767d] mt-1.5 max-w-md">
              Sol, sağ ve orta tuşlarla tıklayarak anahtar (switch) sağlığını ve çift tıklama sorununu kontrol edebilirsiniz.
            </p>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                moveTimesRef.current = [];
                setMouseHz(0);
                setPeakMouseHz(0);
                setClicks({ left: 0, middle: 0, right: 0, doubleFast: 0 });
              }}
              className="mt-5 h-9 px-4 rounded-xl bg-[#252529] hover:bg-[#323237] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 cursor-pointer apple-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sayaçları Sıfırla
            </button>
          </div>
        </div>
      )}

      {/* AUDIO STEREO TEST */}
      {tab === 'audio' && (
        <div className="p-6 rounded-2xl bg-[#141416] hairline space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#f5f5f7]">Stereo Ses ve Kanal Testi</h2>
            <p className="text-sm text-[#a1a1a6]">
              Kulaklık veya hoparlörün sol ve sağ kanallarının doğru bağlandığını kontrol etmek için temiz bir sinüs sinyali gönderir.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { id: 'left' as const, title: 'Sol Kanal', detail: '440 Hz · %100 Sol' },
              { id: 'right' as const, title: 'Sağ Kanal', detail: '523 Hz · %100 Sağ' },
              { id: 'center' as const, title: 'Merkez Stereo', detail: '480 Hz · Dengeli' },
              { id: 'sweep' as const, title: 'Frekans Süpürme', detail: '140 Hz → 2400 Hz' },
            ].map((item) => {
              const active = playingChannel === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (active ? stopAudio() : playTone(item.id))}
                  className={`p-5 rounded-xl text-left transition-colors apple-press space-y-1 ${
                    active
                      ? 'bg-[#0a84ff] text-white'
                      : 'bg-[#0b0b0d] hover:bg-[#1c1c1e] hairline text-[#f5f5f7]'
                  }`}
                >
                  <p className="text-sm font-semibold">{active ? 'Durdur' : item.title}</p>
                  <p className={`text-xs ${active ? 'text-white/80' : 'text-[#76767d]'}`}>
                    {item.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Dead Pixel Overlay */}
      {fullscreenIdx !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] cursor-pointer select-none flex items-end justify-center pb-8"
            style={{ background: PIXEL_COLORS[fullscreenIdx].bg }}
            onClick={() => setFullscreenIdx((i) => (i === null ? 0 : (i + 1) % PIXEL_COLORS.length))}
          >
            <div
              className="px-4 py-2 rounded-full bg-black/70 backdrop-blur-md text-white text-xs font-medium inline-flex items-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <span>
                {PIXEL_COLORS[fullscreenIdx].name} ({fullscreenIdx + 1}/{PIXEL_COLORS.length})
              </span>
              <button
                type="button"
                onClick={exitPixelTest}
                className="p-1 rounded-full hover:bg-white/20"
                aria-label="Testten çık"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
