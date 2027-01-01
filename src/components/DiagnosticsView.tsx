import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Award,
  CheckCircle2,
  Cpu,
  Download,
  Keyboard,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  MousePointerClick,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { CatalogItem } from '../types';
import { getNativeBridge } from '../utils/native';
import { triggerFileDownload } from '../utils/scripts';
import { collectSystemSnapshot } from '../utils/system';
import { dispatchGameReaction, InlineMascotPeek } from './GamerMascot';

type TestTab = 'display' | 'gpu' | 'compute' | 'keyboard' | 'mouse' | 'audio' | 'audit';
type GpuLoadLevel = 'light' | 'medium' | 'heavy';
type AuditStatus = 'pass' | 'warn' | 'fail';

interface DiagnosticsViewProps {
  customItems?: CatalogItem[];
  allItems?: CatalogItem[];
  mascotEnabled?: boolean;
}

interface DisplayBenchResult {
  hz: number;
  avgFrameMs: number;
  jitterMs: number;
  droppedFrames: number;
  resolution: string;
  dpr: number;
  gamut: string;
  hdr: boolean;
  score: number;
}

interface GpuBenchResult {
  renderer: string;
  load: GpuLoadLevel;
  avgFps: number;
  low1Fps: number;
  frameTimeMs: number;
  score: number;
}

interface ComputeBenchResult {
  threads: number;
  mathMops: number;
  memoryMBs: number;
  durationMs: number;
  score: number;
}

interface AuditCheck {
  id: string;
  title: string;
  status: AuditStatus;
  detail: string;
}

interface AuditResult {
  checks: AuditCheck[];
  score: number;
  ranAt: number;
}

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

const TOTAL_MAPPED_KEYS = KEY_ROWS.reduce((acc, row) => acc + row.length, 0);

function getGradeMeta(score: number | null) {
  if (score === null) {
    return {
      grade: '—',
      label: 'Test bekleniyor',
      tone: 'text-[#98989d]',
      summary: 'Bilgisayarınıza puan vermek için aşağıdaki testleri veya otomatik taramayı başlatın.',
    };
  }
  if (score >= 92) {
    return {
      grade: 'A+',
      label: 'Üst Düzey Sistem',
      tone: 'text-[#30d158]',
      summary: 'Donanım tepkisi, ekran akıcılığı ve uygulama güvenlik katmanı kusursuz görünüyor.',
    };
  }
  if (score >= 84) {
    return {
      grade: 'A',
      label: 'Çok İyi Performans',
      tone: 'text-[#30d158]',
      summary: 'Sistem günlük kullanım ve oyun yükleri altında stabil ve akıcı çalışıyor.',
    };
  }
  if (score >= 74) {
    return {
      grade: 'B+',
      label: 'İyi ve Dengeli',
      tone: 'text-[#0a84ff]',
      summary: 'Genel performans iyi; yüksek yenileme hızı veya GPU yükünde küçük iyileştirmeler yapılabilir.',
    };
  }
  if (score >= 60) {
    return {
      grade: 'B',
      label: 'Standart Seviye',
      tone: 'text-[#ff9f0a]',
      summary: 'Bazı bileşenler veya tarayıcı donanım hızlandırması düşük puan verdi.',
    };
  }
  return {
    grade: 'C',
    label: 'İnceleme Gerekli',
    tone: 'text-[#ff453a]',
    summary: 'Düşük kare hızı, donanım hatası veya güvenlik uyarısı saptandı; alt raporu inceleyin.',
  };
}

export function DiagnosticsView({
  customItems = [],
  allItems = [],
  mascotEnabled = true,
}: DiagnosticsViewProps) {
  const nativeBridge = getNativeBridge();
  const [tab, setTab] = useState<TestTab>('display');
  const [suiteRunning, setSuiteRunning] = useState(false);

  // 1. Display state
  const [fullscreenIdx, setFullscreenIdx] = useState<number | null>(null);
  const [displayTesting, setDisplayTesting] = useState(false);
  const [displayResult, setDisplayResult] = useState<DisplayBenchResult | null>(null);

  // 2. GPU Canvas benchmark state
  const gpuCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gpuLoad, setGpuLoad] = useState<GpuLoadLevel>('medium');
  const [gpuRunning, setGpuRunning] = useState(false);
  const [gpuLiveFps, setGpuLiveFps] = useState<number>(0);
  const [gpuResult, setGpuResult] = useState<GpuBenchResult | null>(null);
  const gpuRafRef = useRef<number | null>(null);

  // 3. CPU & RAM Compute benchmark state
  const [computeRunning, setComputeRunning] = useState(false);
  const [computeResult, setComputeResult] = useState<ComputeBenchResult | null>(null);

  // 4. Keyboard & NKRO state
  const [pressedCodes, setPressedCodes] = useState<string[]>([]);
  const [activeCodes, setActiveCodes] = useState<string[]>([]);
  const [peakNkro, setPeakNkro] = useState(0);
  const [lastKey, setLastKey] = useState<{ key: string; code: string; deltaMs: number | null } | null>(null);
  const lastKeyTimeRef = useRef<number>(0);

  // 5. Mouse state
  const [mouseHz, setMouseHz] = useState(0);
  const [peakMouseHz, setPeakMouseHz] = useState(0);
  const [clicks, setClicks] = useState({ left: 0, middle: 0, right: 0, side: 0, doubleFast: 0 });
  const [wheelCount, setWheelCount] = useState({ up: 0, down: 0 });
  const moveTimesRef = useRef<number[]>([]);
  const lastLeftClickRef = useRef<number>(0);

  // 6. Audio & Mic state
  const [playingChannel, setPlayingChannel] = useState<string | null>(null);
  const [testedChannels, setTestedChannels] = useState<string[]>([]);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micPeak, setMicPeak] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscStopTimerRef = useRef<number | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);

  // 7. Security & App Vulnerability Audit state
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);

  // Cleanup all hardware streams/timers on unmount
  useEffect(() => {
    return () => {
      if (oscStopTimerRef.current) window.clearTimeout(oscStopTimerRef.current);
      audioCtxRef.current?.close().catch(() => undefined);
      if (gpuRafRef.current) cancelAnimationFrame(gpuRafRef.current);
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micCtxRef.current?.close().catch(() => undefined);
    };
  }, []);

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

  // Keyboard + NKRO test listeners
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
      const now = performance.now();
      const deltaMs =
        lastKeyTimeRef.current > 0 && !e.repeat ? Math.round(now - lastKeyTimeRef.current) : null;
      if (!e.repeat) lastKeyTimeRef.current = now;

      setLastKey({ key: e.key === ' ' ? 'Space' : e.key, code: e.code, deltaMs });
      setActiveCodes((prev) => {
        const next = prev.includes(e.code) ? prev : [...prev, e.code];
        setPeakNkro((p) => (next.length > p ? next.length : p));
        return next;
      });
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

  // 1. Live Display Hz & VSync Jitter Test
  const runDisplayBenchmark = useCallback((): Promise<DisplayBenchResult> => {
    setDisplayTesting(true);
    return new Promise((resolve) => {
      const deltas: number[] = [];
      let last = 0;
      const start = performance.now();
      const durationMs = 1150;

      const step = (now: number) => {
        if (last > 0) {
          const dt = now - last;
          if (dt > 1 && dt < 120) deltas.push(dt);
        }
        last = now;
        if (now - start < durationMs) {
          requestAnimationFrame(step);
        } else {
          const sorted = [...deltas].sort((a, b) => a - b);
          const median = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 16.67;
          const avg = deltas.length > 0 ? deltas.reduce((s, d) => s + d, 0) / deltas.length : 16.67;
          const rawHz = 1000 / median;
          const standardRates = [60, 75, 90, 100, 120, 144, 165, 180, 240, 360];
          const snapped = standardRates.reduce((p, c) =>
            Math.abs(c - rawHz) < Math.abs(p - rawHz) ? c : p
          );
          const hz = Math.abs(snapped - rawHz) <= 6 ? snapped : Math.round(rawHz);
          const variance =
            deltas.length > 0
              ? deltas.reduce((acc, d) => acc + Math.abs(d - avg), 0) / deltas.length
              : 0;
          const droppedFrames = deltas.filter((d) => d > median * 1.65).length;

          const gamut = window.matchMedia('(color-gamut: rec2020)').matches
            ? 'Rec. 2020'
            : window.matchMedia('(color-gamut: p3)').matches
              ? 'Display P3'
              : 'sRGB';
          const hdr = window.matchMedia('(dynamic-range: high)').matches;

          let score = 68;
          if (hz >= 144) score += 22;
          else if (hz >= 100) score += 16;
          else if (hz >= 75) score += 10;
          else score += 4;
          if (hdr || gamut !== 'sRGB') score += 5;
          if (variance < 1.2) score += 5;
          score -= Math.min(20, droppedFrames * 4);
          score = Math.max(35, Math.min(100, score));

          const res: DisplayBenchResult = {
            hz,
            avgFrameMs: Number(avg.toFixed(2)),
            jitterMs: Number(variance.toFixed(2)),
            droppedFrames,
            resolution: `${window.screen.width} × ${window.screen.height}`,
            dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
            gamut,
            hdr,
            score,
          };
          setDisplayResult(res);
          setDisplayTesting(false);
          resolve(res);
        }
      };
      requestAnimationFrame(step);
    });
  }, []);

  // 2. Real GPU Canvas Stress Benchmark
  const runGpuBenchmark = useCallback(
    async (customLoad?: GpuLoadLevel): Promise<GpuBenchResult> => {
      const targetLoad = customLoad || gpuLoad;
      if (gpuRafRef.current) cancelAnimationFrame(gpuRafRef.current);
      setGpuRunning(true);
      setGpuLiveFps(0);

      const snap = await collectSystemSnapshot().catch(() => null);
      const renderer = snap?.gpuRenderer || 'Tarayıcı Grafik Motoru';

      return new Promise((resolve) => {
        const offscreen = document.createElement('canvas');
        offscreen.width = 640;
        offscreen.height = 220;
        const count = targetLoad === 'heavy' ? 2400 : targetLoad === 'medium' ? 1100 : 420;
        const particles = Array.from({ length: count }, (_, i) => ({
          x: ((i * 73) % 640),
          y: ((i * 137) % 220),
          vx: ((i % 7) - 3) * 1.4 + 0.5,
          vy: ((i % 5) - 2) * 1.4 + 0.5,
          r: (i % 4) + 1.5,
        }));

        const frameTimes: number[] = [];
        let last = performance.now();
        const start = last;
        const durationMs = 2400;

        const tick = (now: number) => {
          const dt = now - last;
          last = now;
          if (dt > 1 && dt < 200) {
            frameTimes.push(dt);
            if (frameTimes.length % 6 === 0) {
              setGpuLiveFps(Math.round(1000 / dt));
            }
          }

          const canvas = gpuCanvasRef.current || offscreen;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const w = canvas.width;
            const h = canvas.height;
            ctx.fillStyle = '#070709';
            ctx.fillRect(0, 0, w, h);

            for (let i = 0; i < particles.length; i += 1) {
              const p = particles[i];
              p.x += p.vx;
              p.y += p.vy;
              if (p.x < 0 || p.x > w) p.vx *= -1;
              if (p.y < 0 || p.y > h) p.vy *= -1;
              ctx.fillStyle = i % 5 === 0 ? 'rgba(48, 209, 88, 0.72)' : 'rgba(10, 132, 255, 0.72)';
              ctx.fillRect(p.x, p.y, p.r, p.r);
            }
          }

          if (now - start < durationMs) {
            gpuRafRef.current = requestAnimationFrame(tick);
          } else {
            gpuRafRef.current = null;
            const avgMs =
              frameTimes.length > 0
                ? frameTimes.reduce((s, d) => s + d, 0) / frameTimes.length
                : 16.67;
            const sortedDesc = [...frameTimes].sort((a, b) => b - a);
            const worstIdx = Math.min(sortedDesc.length - 1, Math.max(0, Math.floor(sortedDesc.length * 0.05)));
            const low1Ms = sortedDesc.length > 0 ? sortedDesc[worstIdx] : avgMs;
            const avgFps = Math.round(1000 / avgMs);
            const low1Fps = Math.round(1000 / low1Ms);

            let score = Math.round((Math.min(avgFps, 144) / 120) * 65 + (Math.min(low1Fps, 90) / 75) * 35);
            if (/swiftshader|llvmpipe|basic render/i.test(renderer)) {
              score = Math.min(score, 54);
            }
            score = Math.max(25, Math.min(100, score));

            const result: GpuBenchResult = {
              renderer,
              load: targetLoad,
              avgFps,
              low1Fps,
              frameTimeMs: Number(avgMs.toFixed(2)),
              score,
            };
            setGpuLiveFps(avgFps);
            setGpuResult(result);
            setGpuRunning(false);
            resolve(result);
          }
        };

        gpuRafRef.current = requestAnimationFrame(tick);
      });
    },
    [gpuLoad]
  );

  // 3. CPU Math & RAM Bandwidth Benchmark
  const runComputeBenchmark = useCallback((): Promise<ComputeBenchResult> => {
    setComputeRunning(true);
    return new Promise((resolve) => {
      window.setTimeout(() => {
        const t0 = performance.now();
        // Stage A: CPU Prime + FP Math
        let primeCount = 0;
        let fpAcc = 0;
        for (let n = 3; n < 140000; n += 2) {
          let isPrime = true;
          for (let d = 3; d * d <= n; d += 2) {
            if (n % d === 0) {
              isPrime = false;
              break;
            }
          }
          if (isPrime) primeCount += 1;
        }
        for (let i = 1; i <= 180000; i += 1) {
          fpAcc += Math.sqrt(i) * Math.sin(i * 0.001);
        }
        const tCpu = Math.max(1, performance.now() - t0);
        // Prevent dead-code elimination
        if (primeCount < 0 && fpAcc < -1e9) return;

        // Stage B: TypedArray RAM Bandwidth (copy passes over 16 MB buffer)
        const tMem0 = performance.now();
        const len = 2 * 1024 * 1024; // 16 MB Float64Array
        const src = new Float64Array(len);
        const dst = new Float64Array(len);
        for (let i = 0; i < len; i += 64) src[i] = i * 0.5;
        for (let pass = 0; pass < 10; pass += 1) {
          dst.set(src);
        }
        const tMem = Math.max(1, performance.now() - tMem0);
        const totalDuration = performance.now() - t0;

        const mathMops = Number(((320000 / tCpu) * 1000 / 1000).toFixed(1));
        const copiedMb = (len * 8 * 10) / (1024 * 1024);
        const memoryMBs = Math.round((copiedMb / tMem) * 1000);
        const threads = navigator.hardwareConcurrency || 4;

        const cpuSub = Math.min(50, Math.round((320 / Math.max(45, tCpu)) * 38) + Math.min(12, threads));
        const memSub = Math.min(50, Math.round((memoryMBs / 8500) * 50));
        const score = Math.max(30, Math.min(100, cpuSub + memSub));

        const res: ComputeBenchResult = {
          threads,
          mathMops,
          memoryMBs,
          durationMs: Math.round(totalDuration),
          score,
        };
        setComputeResult(res);
        setComputeRunning(false);
        resolve(res);
      }, 30);
    });
  }, []);

  // 7. Comprehensive App Security & System Integrity Audit
  const runSecurityAudit = useCallback(async (): Promise<AuditResult> => {
    setAuditRunning(true);
    const checks: AuditCheck[] = [];

    // Check 1: Execution context isolation
    const isDesktop = Boolean(nativeBridge);
    const secureCtx = typeof window !== 'undefined' ? window.isSecureContext : false;
    checks.push({
      id: 'context',
      title: 'Çalışma Bağlamı ve Masaüstü İzolasyonu',
      status: isDesktop || secureCtx ? 'pass' : 'warn',
      detail: isDesktop
        ? 'Masaüstü penceresi contextIsolation ve sandbox korumasıyla çalışıyor.'
        : secureCtx
          ? 'Güvenli HTTPS / yerel tarayıcı bağlamı etkin.'
          : 'Sayfa güvenli olmayan HTTP kökeninden açılmış.',
    });

    // Check 2: Catalog & Custom Item URL sanitization
    const unsafeUrls = allItems.filter((item) => {
      try {
        const u = new URL(item.officialUrl);
        return u.protocol !== 'https:' && u.protocol !== 'http:';
      } catch {
        return true;
      }
    });
    const httpOnlyCustom = customItems.filter((item) => item.officialUrl.startsWith('http://'));
    checks.push({
      id: 'urls',
      title: 'Katalog ve Özel Bağlantı Doğrulaması',
      status: unsafeUrls.length > 0 ? 'fail' : httpOnlyCustom.length > 0 ? 'warn' : 'pass',
      detail:
        unsafeUrls.length > 0
          ? `${unsafeUrls.length} öğede geçersiz URL protokolü bulundu.`
          : httpOnlyCustom.length > 0
            ? `${allItems.length} bağlantı doğrulandı (${httpOnlyCustom.length} özel öğe şifresiz HTTP kullanıyor).`
            : `${allItems.length} katalog öğesinin tamamı geçerli HTTP/HTTPS bağlantısına sahip.`,
    });

    // Check 3: Winget package identifier safety
    const badWinget = allItems.filter(
      (item) => item.wingetId && !/^[A-Za-z0-9._+-]+$/.test(item.wingetId.trim())
    );
    checks.push({
      id: 'winget',
      title: 'Winget Paket Kimliği Karakter Koruması',
      status: badWinget.length > 0 ? 'fail' : 'pass',
      detail:
        badWinget.length > 0
          ? `${badWinget.length} öğede Winget kimliği geçersiz karakter içeriyor.`
          : 'Tüm Winget paket kimlikleri güvenli karakter kümesiyle doğrulandı.',
    });

    // Check 4: LocalStorage integrity
    let corruptKeys = 0;
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('kurulum-pro:')) continue;
        const val = localStorage.getItem(k);
        if (val && (val.startsWith('[') || val.startsWith('{'))) {
          try {
            JSON.parse(val);
          } catch {
            corruptKeys += 1;
          }
        }
      }
    } catch {
      corruptKeys = -1;
    }
    checks.push({
      id: 'storage',
      title: 'Yerel Veri ve Profil Bütünlüğü',
      status: corruptKeys === 0 ? 'pass' : 'warn',
      detail:
        corruptKeys === 0
          ? 'Tüm kayıtlı profiller, özel listeler ve ayar anahtarları sağlam.'
          : corruptKeys < 0
            ? 'Tarayıcı depolama alanına erişim kısıtlı.'
            : `${corruptKeys} yerel depolama kaydında bozuk JSON tespit edildi.`,
    });

    // Check 5: Desktop-only live Windows Event Log & Disk health check
    if (nativeBridge) {
      try {
        const [specs, errRes] = await Promise.all([
          nativeBridge.getSystemSpecs().catch(() => null),
          nativeBridge.getRecentErrors().catch(() => ({ ok: false, events: [] })),
        ]);
        const unhealthyDisks = (specs?.disks || []).filter(
          (d) => d.HealthStatus && !/healthy|ok|sağlam/i.test(d.HealthStatus)
        );
        checks.push({
          id: 'win-disks',
          title: 'Fiziksel Disk S.M.A.R.T. Sağlığı',
          status: unhealthyDisks.length > 0 ? 'fail' : 'pass',
          detail:
            unhealthyDisks.length > 0
              ? `${unhealthyDisks.length} diskte S.M.A.R.T. uyarısı mevcut.`
              : `${specs?.disks?.length || 0} fiziksel disk sağlıklı görünüyor.`,
        });

        const criticalCount = (errRes.events || []).filter((e) => /kritik|critical/i.test(e.level)).length;
        checks.push({
          id: 'win-events',
          title: 'Windows Son 14 Gün Kritik Sistem Olayları',
          status: criticalCount > 3 ? 'warn' : 'pass',
          detail:
            criticalCount > 0
              ? `Son 14 günde ${criticalCount} kritik sistem olayı kaydedilmiş.`
              : 'Son 14 günde kritik sistem çökmesi veya mavi ekran kaydı bulunamadı.',
        });
      } catch {
        // Skip if bridge query unavailable
      }
    }

    const totalScore = Math.round(
      checks.reduce((acc, c) => acc + (c.status === 'pass' ? 100 : c.status === 'warn' ? 70 : 25), 0) /
        Math.max(1, checks.length)
    );

    const res: AuditResult = {
      checks,
      score: totalScore,
      ranAt: Date.now(),
    };
    setAuditResult(res);
    setAuditRunning(false);
    return res;
  }, [allItems, customItems, nativeBridge]);

  // Run full automated diagnostic + audit suite
  async function handleRunFullSuite() {
    if (suiteRunning) return;
    setSuiteRunning(true);
    dispatchGameReaction(
      'Benchmark Modu',
      'Donanım arenası açıldı! Hz, GPU FPS ve sistem sağlığı test ediliyor.',
      'sora'
    );
    try {
      await runDisplayBenchmark();
      await runComputeBenchmark();
      await runGpuBenchmark(gpuLoad);
      await runSecurityAudit();
      dispatchGameReaction(
        'PC Karnesi',
        'Tüm testler tamamlandı! Bakalım sistemin bu sezon hangi rütbeyi aldı?',
        'lina'
      );
    } finally {
      setSuiteRunning(false);
    }
  }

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
    } else if (e.button === 3 || e.button === 4) {
      setClicks((c) => ({ ...c, side: c.side + 1 }));
    }
  }

  function handleMouseWheel(e: React.WheelEvent) {
    if (e.deltaY < 0) setWheelCount((w) => ({ ...w, up: w.up + 1 }));
    else if (e.deltaY > 0) setWheelCount((w) => ({ ...w, down: w.down + 1 }));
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
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    setTestedChannels((prev) => (prev.includes(mode) ? prev : [...prev, mode]));

    oscStopTimerRef.current = window.setTimeout(() => {
      stopAudio();
    }, (dur + 0.1) * 1000);
  }

  function stopMicTest() {
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    micCtxRef.current?.close().catch(() => undefined);
    micCtxRef.current = null;
    setMicActive(false);
    setMicLevel(0);
  }

  async function startMicTest() {
    if (micActive) {
      stopMicTest();
      return;
    }
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      micCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setMicActive(true);

      const loop = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const pct = Math.min(100, Math.round(rms * 320));
        setMicLevel(pct);
        setMicPeak((p) => (pct > p ? pct : p));
        micRafRef.current = requestAnimationFrame(loop);
      };
      micRafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError('Mikrofon izni verilmedi veya cihaz algılanamadı.');
      stopMicTest();
    }
  }

  // Dynamic PC Grade Calculation from real measured metrics
  const keyboardScore = useMemo(() => {
    if (pressedCodes.length === 0) return null;
    const coverage = Math.min(70, Math.round((pressedCodes.length / 25) * 70));
    const nkro = Math.min(30, peakNkro * 6);
    return Math.min(100, coverage + nkro);
  }, [pressedCodes.length, peakNkro]);

  const mouseScore = useMemo(() => {
    const totalClicks = clicks.left + clicks.middle + clicks.right + clicks.side;
    if (peakMouseHz === 0 && totalClicks === 0) return null;
    let s = 72;
    if (peakMouseHz >= 500) s += 20;
    else if (peakMouseHz >= 200) s += 14;
    else if (peakMouseHz >= 90) s += 8;
    if (totalClicks >= 3) s += 8;
    s -= Math.min(40, clicks.doubleFast * 18);
    return Math.max(25, Math.min(100, s));
  }, [peakMouseHz, clicks]);

  const audioScore = useMemo(() => {
    if (testedChannels.length === 0 && micPeak === 0) return null;
    const chanScore = Math.min(80, testedChannels.length * 20);
    const micBonus = micPeak > 3 ? 20 : 0;
    return Math.min(100, Math.max(50, chanScore + micBonus));
  }, [testedChannels.length, micPeak]);

  const completedScores = useMemo(() => {
    const items: { label: string; score: number | null; detail: string }[] = [
      {
        label: 'Ekran',
        score: displayResult?.score ?? null,
        detail: displayResult ? `${displayResult.hz} Hz` : 'Ölçülmedi',
      },
      {
        label: 'GPU & FPS',
        score: gpuResult?.score ?? null,
        detail: gpuResult ? `${gpuResult.avgFps} FPS` : 'Ölçülmedi',
      },
      {
        label: 'CPU & RAM',
        score: computeResult?.score ?? null,
        detail: computeResult ? `${computeResult.mathMops} Mops/sn` : 'Ölçülmedi',
      },
      {
        label: 'Klavye',
        score: keyboardScore,
        detail: keyboardScore !== null ? `${pressedCodes.length} tuş · ${peakNkro} NKRO` : 'Test edilmedi',
      },
      {
        label: 'Fare',
        score: mouseScore,
        detail:
          mouseScore !== null
            ? `${peakMouseHz} Hz${clicks.doubleFast > 0 ? ` · ${clicks.doubleFast} çift tık` : ''}`
            : 'Test edilmedi',
      },
      {
        label: 'Ses & Mik.',
        score: audioScore,
        detail: audioScore !== null ? `${testedChannels.length}/4 kanal` : 'Test edilmedi',
      },
      {
        label: 'Uygulama Açık Testi',
        score: auditResult?.score ?? null,
        detail: auditResult
          ? `${auditResult.checks.filter((c) => c.status === 'pass').length}/${auditResult.checks.length} temiz`
          : 'Taranmadı',
      },
    ];
    return items;
  }, [
    displayResult,
    gpuResult,
    computeResult,
    keyboardScore,
    pressedCodes.length,
    peakNkro,
    mouseScore,
    peakMouseHz,
    clicks.doubleFast,
    audioScore,
    testedChannels.length,
    auditResult,
  ]);

  const overallScore = useMemo(() => {
    const scored = completedScores.filter((s) => s.score !== null);
    if (scored.length === 0) return null;
    const sum = scored.reduce((acc, s) => acc + (s.score || 0), 0);
    return Math.round(sum / scored.length);
  }, [completedScores]);

  const gradeMeta = getGradeMeta(overallScore);

  function handleExportReport() {
    const payload = JSON.stringify(
      {
        app: 'Kurulum Pro',
        generatedAt: new Date().toISOString(),
        overallScore,
        grade: gradeMeta.grade,
        summary: gradeMeta.summary,
        display: displayResult,
        gpu: gpuResult,
        compute: computeResult,
        keyboard: { testedKeys: pressedCodes.length, peakNkro, score: keyboardScore },
        mouse: { peakHz: peakMouseHz, clicks, wheel: wheelCount, score: mouseScore },
        audio: { testedChannels, micPeak, score: audioScore },
        securityAudit: auditResult,
      },
      null,
      2
    );
    triggerFileDownload(
      'kurulum-pro-pc-test-raporu.json',
      payload,
      'application/json;charset=utf-8'
    );
  }

  return (
    <div className="space-y-7 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            Donanım, Ekran Testleri ve PC Karnesi
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">
            Ekran Hz, GPU kare hızı, CPU/RAM hesaplama, klavye anti-ghosting, fare anahtarı, ses/mikrofon ve uygulama güvenlik açıklarını tek merkezden test edip PC’nize not verin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRunFullSuite}
            disabled={suiteRunning}
            className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press shadow-[0_10px_24px_-10px_rgba(10,132,255,0.85)]"
          >
            <Play className="w-3.5 h-3.5" />
            {suiteRunning ? 'Testler Çalışıyor...' : 'Otomatik Testleri Başlat'}
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            disabled={overallScore === null}
            className="h-10 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] disabled:opacity-40 hairline text-[#f5f5f7] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <Download className="w-3.5 h-3.5" />
            Raporu İndir
          </button>
        </div>
      </div>

      {/* Live Dynamic PC Grade Panel */}
      <section className="p-6 sm:p-7 rounded-[26px] kp-panel space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-[22px] bg-black hairline flex flex-col items-center justify-center shrink-0">
              <span className={`text-3xl font-semibold tracking-tight ${gradeMeta.tone}`}>
                {gradeMeta.grade}
              </span>
              <span className="text-[11px] font-mono text-[#636366] tabular-nums">
                {overallScore !== null ? `${overallScore}/100` : 'Hazır'}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className={`w-4 h-4 ${gradeMeta.tone}`} />
                <h2 className="text-lg font-semibold text-[#f5f5f7]">{gradeMeta.label}</h2>
              </div>
              <p className="text-sm text-[#98989d] max-w-2xl">{gradeMeta.summary}</p>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <p className="text-xs text-[#636366] tabular-nums">
              Tamamlanan: {completedScores.filter((s) => s.score !== null).length} / {completedScores.length} kategori
            </p>
            <InlineMascotPeek
              mascot="sora"
              game="Aim Lab · Benchmark"
              quote="Ekran Hz ve GPU tepkini ölçüp PC’ne S+ notunu verelim!"
              enabled={mascotEnabled}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-4 hairline-t">
          {completedScores.map((c) => (
            <div key={c.label} className="space-y-1">
              <p className="text-[11px] text-[#98989d] truncate">{c.label}</p>
              <p
                className={`text-base font-semibold tabular-nums ${
                  c.score === null
                    ? 'text-[#636366]'
                    : c.score >= 85
                      ? 'text-[#30d158]'
                      : c.score >= 65
                        ? 'text-[#0a84ff]'
                        : 'text-[#ff9f0a]'
                }`}
              >
                {c.score !== null ? `${c.score} Puan` : '—'}
              </p>
              <p className="text-[11px] text-[#636366] truncate tabular-nums">{c.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Segmented Test Navigation */}
      <div className="flex items-center gap-1 p-1 rounded-full kp-panel overflow-x-auto max-w-full w-fit">
        {[
          { id: 'display' as const, label: 'Ekran & Hz', icon: Maximize2 },
          { id: 'gpu' as const, label: 'GPU & FPS', icon: Monitor },
          { id: 'compute' as const, label: 'CPU & RAM', icon: Cpu },
          { id: 'keyboard' as const, label: 'Klavye', icon: Keyboard },
          { id: 'mouse' as const, label: 'Fare', icon: MousePointerClick },
          { id: 'audio' as const, label: 'Ses & Mik.', icon: Volume2 },
          { id: 'audit' as const, label: 'Açık & Bütünlük Testi', icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press ${
                tab === item.id
                  ? 'bg-[#0a84ff] text-white shadow-sm'
                  : 'text-[#98989d] hover:text-[#f5f5f7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DISPLAY / REFRESH RATE / GRADIENT */}
      {tab === 'display' && (
        <div className="space-y-5 animate-view-enter">
          <div className="p-6 rounded-[24px] kp-panel space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">
                  Canlı Yenileme Hızı (Hz) ve Kare Kararlılığı Ölçümü
                </h2>
                <p className="text-sm text-[#98989d]">
                  Monitörün gerçek yenileme hızını, kare sapmasını ve renk gamını ölçün. Yüksek Hz monitörlerde Windows ayarlarını kontrol etmek için idealdir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => runDisplayBenchmark()}
                disabled={displayTesting}
                className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto apple-press"
              >
                <Activity className="w-3.5 h-3.5" />
                {displayTesting ? 'Ölçülüyor...' : 'Ekran Hz Ölç'}
              </button>
            </div>

            {displayResult && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 hairline-t">
                <div>
                  <p className="text-xs text-[#98989d]">Algılanan Yenileme</p>
                  <p className="text-2xl font-semibold text-[#0a84ff] tabular-nums mt-0.5">
                    {displayResult.hz} Hz
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#98989d]">Kare Süresi / Sapma</p>
                  <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1">
                    {displayResult.avgFrameMs} ms · ±{displayResult.jitterMs} ms
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#98989d]">Çözünürlük ve Ölçek</p>
                  <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1">
                    {displayResult.resolution} ({displayResult.dpr}x)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#98989d]">Renk Uzayı / Düşen Kare</p>
                  <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1">
                    {displayResult.gamut} · {displayResult.hdr ? 'HDR' : 'SDR'} · {displayResult.droppedFrames}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 rounded-[24px] kp-panel space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">Ölü Piksel ve Işık Sızması Testi</h2>
                <p className="text-sm text-[#98989d]">
                  Tam ekran testini başlatın; tıklayarak veya ok tuşlarıyla renkleri gezin, <span className="font-mono text-[#f5f5f7]">Esc</span> ile çıkın.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startPixelTest(0)}
                className="h-10 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-[#f5f5f7] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto apple-press"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#0a84ff]" />
                Tam Ekran Başlat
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
                    className="h-20 rounded-2xl hairline transition-transform duration-200 group-hover:scale-[1.03]"
                    style={{ background: swatch.bg }}
                  />
                  <p className="text-xs text-[#98989d] group-hover:text-[#f5f5f7] truncate">
                    {swatch.name}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-[24px] kp-panel space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Renk Geçişi (Banding) ve Kontrast Kontrolü</h2>
              <p className="text-sm text-[#98989d]">
                Aşağıdaki ton geçişlerinde keskin çizgiler veya bloklanma görüyorsanız panel renk bit derinliğini (8/10-bit) kontrol edin.
              </p>
            </div>
            <div className="space-y-2.5">
              <div
                className="h-10 rounded-xl hairline"
                style={{ background: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)' }}
              />
              <div
                className="h-10 rounded-xl hairline"
                style={{ background: 'linear-gradient(90deg, #000000 0%, #0a84ff 50%, #ffffff 100%)' }}
              />
              <div className="grid grid-cols-8 gap-1.5 pt-1">
                {['#050505', '#101012', '#1c1c1e', '#2c2c2e', '#48484a', '#8e8e93', '#d1d1d6', '#ffffff'].map(
                  (hex) => (
                    <div
                      key={hex}
                      className="h-9 rounded-lg hairline flex items-center justify-center text-[10px] font-mono text-[#98989d]"
                      style={{ backgroundColor: hex }}
                    >
                      {hex === '#ffffff' ? '' : hex}
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GPU & FPS BENCHMARK */}
      {tab === 'gpu' && (
        <div className="p-6 rounded-[24px] kp-panel space-y-5 animate-view-enter">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">GPU Grafik Yük ve FPS Testi</h2>
              <p className="text-sm text-[#98989d]">
                Gerçek zamanlı parçacık çizimi ile ekran kartınızın kare hızı akıcılığını ve %1 en düşük FPS kararlılığını ölçün.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-full bg-black hairline">
                {(
                  [
                    { id: 'light', label: 'Hafif' },
                    { id: 'medium', label: 'Orta' },
                    { id: 'heavy', label: 'Yoğun' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={gpuRunning}
                    onClick={() => setGpuLoad(lvl.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium apple-press ${
                      gpuLoad === lvl.id ? 'bg-[#0a84ff] text-white' : 'text-[#98989d] hover:text-white'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => runGpuBenchmark()}
                disabled={gpuRunning}
                className="h-9 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
              >
                <Play className="w-3.5 h-3.5" />
                {gpuRunning ? `Çalışıyor (${gpuLiveFps} FPS)` : 'GPU Testini Başlat'}
              </button>
            </div>
          </div>

          <canvas
            ref={gpuCanvasRef}
            width={640}
            height={220}
            className="w-full h-52 rounded-2xl bg-[#070709] hairline block"
          />

          {gpuResult && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 hairline-t">
              <div>
                <p className="text-xs text-[#98989d]">Ortalama FPS</p>
                <p className="text-2xl font-semibold text-[#30d158] tabular-nums mt-0.5">
                  {gpuResult.avgFps} FPS
                </p>
              </div>
              <div>
                <p className="text-xs text-[#98989d]">%1 Düşük / Kare Süresi</p>
                <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1">
                  {gpuResult.low1Fps} FPS · {gpuResult.frameTimeMs} ms
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-[#98989d]">Algılanan Grafik Birimi</p>
                <p className="text-sm font-medium text-[#f5f5f7] truncate mt-1.5">
                  {gpuResult.renderer}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CPU & MEMORY BENCHMARK */}
      {tab === 'compute' && (
        <div className="p-6 rounded-[24px] kp-panel space-y-5 animate-view-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">İşlemci (CPU) ve Bellek (RAM) Hız Testi</h2>
              <p className="text-sm text-[#98989d]">
                Tek çekirdek matematiksel işlem hızı ve bellek kopyalama bant genişliğini doğrudan ölçer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => runComputeBenchmark()}
              disabled={computeRunning}
              className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto apple-press"
            >
              <Cpu className="w-3.5 h-3.5" />
              {computeRunning ? 'Hesaplanıyor...' : 'CPU / RAM Ölç'}
            </button>
          </div>

          {computeResult ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 hairline-t">
              <div>
                <p className="text-xs text-[#98989d]">Matematik İşlem Hızı</p>
                <p className="text-2xl font-semibold text-[#0a84ff] tabular-nums mt-0.5">
                  {computeResult.mathMops} Mops/sn
                </p>
              </div>
              <div>
                <p className="text-xs text-[#98989d]">Bellek Bant Genişliği</p>
                <p className="text-2xl font-semibold text-[#30d158] tabular-nums mt-0.5">
                  {computeResult.memoryMBs} MB/sn
                </p>
              </div>
              <div>
                <p className="text-xs text-[#98989d]">Mantıksal Çekirdek</p>
                <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums mt-0.5">
                  {computeResult.threads} İş Parçacığı
                </p>
              </div>
              <div>
                <p className="text-xs text-[#98989d]">Ölçüm Süresi / Puan</p>
                <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums mt-0.5">
                  {computeResult.durationMs} ms · {computeResult.score}/100
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#636366] pt-2">
              Ölçümü başlatmak için yukarıdaki butona tıklayın (yaklaşık 1 saniye sürer).
            </p>
          )}
        </div>
      )}

      {/* TAB 4: KEYBOARD & NKRO TEST */}
      {tab === 'keyboard' && (
        <div className="space-y-5 animate-view-enter">
          <div className="p-6 rounded-[24px] kp-panel space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">Canlı Klavye ve Anti-Ghosting (NKRO) Testi</h2>
                <p className="text-sm text-[#98989d]">
                  {lastKey ? (
                    <>
                      Son tuş: <span className="font-mono text-[#f5f5f7]">{lastKey.key}</span> ({lastKey.code})
                      {lastKey.deltaMs !== null ? ` · ${lastKey.deltaMs} ms` : ''} · Test edilen:{' '}
                      <span className="tabular-nums text-[#30d158]">
                        {pressedCodes.length}/{TOTAL_MAPPED_KEYS}
                      </span>{' '}
                      · Maks. Eşzamanlı (NKRO):{' '}
                      <span className="tabular-nums text-[#0a84ff] font-semibold">{peakNkro}</span>
                    </>
                  ) : (
                    'Tek tek tuşlara veya aynı anda birden çok tuşa basarak anti-ghosting kapasitesini test edin.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPressedCodes([]);
                  setActiveCodes([]);
                  setPeakNkro(0);
                  setLastKey(null);
                  lastKeyTimeRef.current = 0;
                }}
                className="h-9 px-4 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-xs font-medium text-[#f5f5f7] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto apple-press"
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
                          className={`h-11 px-2 rounded-xl text-xs font-medium flex items-center justify-center select-none transition-colors duration-100 ${
                            k.wide ?? 'flex-1'
                          } ${
                            isActive
                              ? 'bg-[#0a84ff] text-white'
                              : wasPressed
                                ? 'bg-[#122a19] border border-[#30d158]/40 text-[#30d158]'
                                : 'bg-[#141416] hairline text-[#98989d]'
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

      {/* TAB 5: MOUSE POLLING, SWITCH & WHEEL TEST */}
      {tab === 'mouse' && (
        <div className="space-y-6 animate-view-enter">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-y-5 lg:gap-y-0 lg:divide-x lg:divide-white/[0.08] pb-6 hairline-b">
            <div className="lg:pr-5">
              <p className="text-xs text-[#98989d]">Anlık Polling</p>
              <p className="text-2xl font-semibold text-[#f5f5f7] tabular-nums mt-1">{mouseHz} Hz</p>
            </div>
            <div className="lg:px-5">
              <p className="text-xs text-[#98989d]">En Yüksek Hz</p>
              <p className="text-2xl font-semibold text-[#0a84ff] tabular-nums mt-1">{peakMouseHz} Hz</p>
            </div>
            <div className="lg:px-5">
              <p className="text-xs text-[#98989d]">Tıklamalar (L/M/R/Yan)</p>
              <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1.5">
                {clicks.left} · {clicks.middle} · {clicks.right} · {clicks.side}
              </p>
            </div>
            <div className="lg:px-5">
              <p className="text-xs text-[#98989d]">Tekerlek (Yukarı/Aşağı)</p>
              <p className="text-lg font-semibold text-[#f5f5f7] tabular-nums mt-1.5">
                ↑{wheelCount.up} · ↓{wheelCount.down}
              </p>
            </div>
            <div className="lg:pl-5">
              <p className="text-xs text-[#98989d]">Şüpheli Çift Tık (&lt;85ms)</p>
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
            onWheel={handleMouseWheel}
            onContextMenu={(e) => e.preventDefault()}
            className="h-64 rounded-[24px] kp-panel flex flex-col items-center justify-center text-center px-6 select-none cursor-crosshair transition-colors hover:bg-[#1c1c1e]"
          >
            <p className="text-base font-medium text-[#f5f5f7]">
              Fareyi bu alanda hızlıca hareket ettirin, tıklayın veya tekerleği çevirin
            </p>
            <p className="text-xs text-[#636366] mt-1.5 max-w-md">
              Sol, sağ, orta, yan tuşlar ve kaydırma tekerleği arızaları ile anahtar çift tıklama sorunlarını canlı yakalar.
            </p>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                moveTimesRef.current = [];
                setMouseHz(0);
                setPeakMouseHz(0);
                setClicks({ left: 0, middle: 0, right: 0, side: 0, doubleFast: 0 });
                setWheelCount({ up: 0, down: 0 });
              }}
              className="mt-5 h-9 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer apple-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sayaçları Sıfırla
            </button>
          </div>
        </div>
      )}

      {/* TAB 6: AUDIO & MICROPHONE */}
      {tab === 'audio' && (
        <div className="space-y-5 animate-view-enter">
          <div className="p-6 rounded-[24px] kp-panel space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Stereo Hoparlör ve Kanal Testi</h2>
              <p className="text-sm text-[#98989d]">
                Sol ve sağ kanalların doğru bağlandığını kontrol etmek için temiz bir sinüs sinyali gönderir.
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
                const tested = testedChannels.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => (active ? stopAudio() : playTone(item.id))}
                    className={`p-5 rounded-2xl text-left transition-colors apple-press space-y-1 ${
                      active
                        ? 'bg-[#0a84ff] text-white shadow-[0_10px_24px_-10px_rgba(10,132,255,0.85)]'
                        : 'bg-[#141416] hover:bg-[#2c2c2e] hairline text-[#f5f5f7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{active ? 'Durdur' : item.title}</p>
                      {tested && !active && <CheckCircle2 className="w-4 h-4 text-[#30d158]" />}
                    </div>
                    <p className={`text-xs ${active ? 'text-white/80' : 'text-[#636366]'}`}>
                      {item.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6 rounded-[24px] kp-panel space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#f5f5f7]">Canlı Mikrofon Giriş Testi</h2>
                <p className="text-sm text-[#98989d]">
                  Sesinizi kaydetmeden ve dışarı göndermeden anlık mikrofon giriş sinyalini ölçer.
                </p>
              </div>
              <button
                type="button"
                onClick={startMicTest}
                className={`h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap apple-press ${
                  micActive
                    ? 'bg-[#ff453a] text-white'
                    : 'bg-[#0a84ff] hover:bg-[#409cff] text-white'
                }`}
              >
                {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {micActive ? 'Mikrofonu Kapat' : 'Mikrofonu Test Et'}
              </button>
            </div>

            <div className="space-y-2">
              <div className="h-3 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-75 ${
                    micLevel > 78 ? 'bg-[#ff9f0a]' : 'bg-[#30d158]'
                  }`}
                  style={{ width: `${micLevel}%` }}
                />
              </div>
              <p className="text-xs text-[#636366] tabular-nums">
                Anlık seviye: %{micLevel} · En yüksek algılanan: %{micPeak}
              </p>
              {micError && <p className="text-xs text-[#ff453a]">{micError}</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: SECURITY & INTEGRITY AUDIT */}
      {tab === 'audit' && (
        <div className="p-6 rounded-[24px] kp-panel space-y-5 animate-view-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#f5f5f7]">
                Uygulama Güvenlik ve Sistem Bütünlüğü Açık Denetimi
              </h2>
              <p className="text-sm text-[#98989d]">
                Uygulama içi veri doğrulaması, URL protokol koruması, Winget kimlik kontrolleri ve masaüstü modunda Windows disk/olay sağlığını tarar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => runSecurityAudit()}
              disabled={auditRunning}
              className="h-10 px-5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto apple-press"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {auditRunning ? 'Taranıyor...' : 'Güvenlik Taramasını Başlat'}
            </button>
          </div>

          {auditResult ? (
            <div className="divide-y divide-white/[0.07] rounded-2xl bg-black/50 hairline px-5">
              {auditResult.checks.map((chk) => (
                <div key={chk.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#f5f5f7]">{chk.title}</p>
                    <p className="text-xs text-[#98989d]">{chk.detail}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap ${
                      chk.status === 'pass'
                        ? 'text-[#30d158]'
                        : chk.status === 'warn'
                          ? 'text-[#ff9f0a]'
                          : 'text-[#ff453a]'
                    }`}
                  >
                    {chk.status === 'pass' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" />
                    )}
                    {chk.status === 'pass' ? 'Temiz' : chk.status === 'warn' ? 'Uyarı' : 'Risk'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#636366] pt-2">
              Uygulamada veya cihaz bağlantılarında açık olup olmadığını denetlemek için taramayı başlatın.
            </p>
          )}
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
              className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-xl text-white text-xs font-medium inline-flex items-center gap-3"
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
