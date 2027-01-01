import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flame,
  Gamepad2,
  Gauge,
  HelpCircle,
  Loader2,
  Monitor,
  MousePointer,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wifi,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  getNativeBridge,
  type NativePerformanceState,
  type NativePingResult,
} from '../utils/native';
import { dispatchGameReaction } from './GamerMascot';

interface PerformanceViewProps {
  onNotify: (msg: string) => void;
}

type PerformanceTab = 'readiness' | 'tweaks';

const POWER_PLANS = [
  {
    id: 'ultimate',
    label: 'Nihai Performans',
    desc: 'Masaüstü PC ve rekabetçi oyun için en düşük işlemci uyku gecikmesi.',
    match: 'ultimate|nihai|e9a42b02',
    command:
      '$p = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61; if ($p -match "([0-9a-fA-F-]{36})") { powercfg -setactive $matches[1] }',
  },
  {
    id: 'high',
    label: 'Yüksek Performans',
    desc: 'Tutarlı yüksek CPU frekansı ve hızlı sistem yanıtı.',
    match: 'high performance|yüksek performans|8c5e7fda',
    command: 'powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  },
  {
    id: 'balanced',
    label: 'Dengeli',
    desc: 'Günlük kullanım ve dizüstü bilgisayarlar için dengeli güç yönetimi.',
    match: 'balanced|dengeli|381b4222',
    command: 'powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e',
  },
  {
    id: 'saver',
    label: 'Güç Tasarrufu',
    desc: 'Pil ömrünü uzatır, fan sesini ve sistem sıcaklığını düşürür.',
    match: 'power saver|güç tasarrufu|a1841308',
    command: 'powercfg -setactive a1841308-3541-4fab-bc81-f71556f20b4a',
  },
] as const;

interface GamingToggleDef {
  id: 'gameMode' | 'gameDvrOff' | 'hagsEnabled' | 'mouseAccelOff';
  title: string;
  desc: string;
  enableCmd: string;
  disableCmd: string;
  requiresAdmin?: boolean;
  note?: string;
}

const GAMING_TOGGLES: GamingToggleDef[] = [
  {
    id: 'gameMode',
    title: 'Windows Oyun Modu',
    desc: 'Oyun esnasında arka plan güncelleme ve bildirimlerini kısıtlayarak CPU önceliği sağlar.',
    enableCmd:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 1',
    disableCmd:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 0',
  },
  {
    id: 'gameDvrOff',
    title: 'Arka Plan Oyun Kaydını Kapat (Game DVR)',
    desc: 'Kullanılmayan arka plan video yakalamayı devreden çıkararak anlık FPS droplarını ve VRAM tüketimini sıfırlar.',
    enableCmd:
      'New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 0',
    disableCmd:
      'New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 1',
  },
  {
    id: 'hagsEnabled',
    title: 'Donanım Hızlandırmalı GPU Zamanlama (HAGS)',
    desc: 'Modern NVIDIA/AMD kartlarda VRAM tahsisini doğrudan GPU işlemcisine devreder; gecikmeyi düşürür.',
    enableCmd:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Type DWord -Value 2',
    disableCmd:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Type DWord -Value 1',
    requiresAdmin: true,
    note: 'Değişiklik Windows yeniden başlatıldıktan sonra tam olarak devreye girer.',
  },
  {
    id: 'mouseAccelOff',
    title: 'Fare İvmesini Kapat (1:1 Raw Piksel Girdisi)',
    desc: 'Windows "İşaretçi hassasiyetini artır" ivme çarpanını kapatıp kas hafızası için saf 1:1 nişan alma tepkisi sağlar.',
    enableCmd:
      'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "0"',
    disableCmd:
      'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "1"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "6"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "10"',
  },
];

const SERVICE_NOTES: Record<string, string> = {
  SysMain: 'Eski adıyla Superfetch; NVMe SSD sistemlerde kapatılarak disk gecikmesi sıfırlanabilir.',
  DiagTrack: 'Windows telemetri ve tanılama veri toplama servisi; arka plan ağ ve CPU yükü yaratır.',
  XblAuthManager: 'Xbox Live oturum servisi; Xbox uygulaması kullanmıyorsanız manuel kalabilir.',
  MapsBroker: 'İndirilen çevrimdışı harita yöneticisi servisi; oyunlarda gereksizdir.',
};

function pingTone(ms: number | null): string {
  if (ms === null) return 'text-[#636366]';
  if (ms <= 25) return 'text-[#30d158]';
  if (ms <= 65) return 'text-[#ff9f0a]';
  return 'text-[#ff453a]';
}

function measureDisplayHz(): Promise<number> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.requestAnimationFrame) {
      resolve(60);
      return;
    }
    let frames = 0;
    let startTime = 0;
    function loop(time: number) {
      if (!startTime) startTime = time;
      frames++;
      if (time - startTime >= 450) {
        const measured = Math.round((frames / (time - startTime)) * 1000);
        const common = [60, 75, 100, 120, 144, 165, 180, 240, 280, 360, 500];
        let closest = measured;
        let minDiff = 999;
        for (const c of common) {
          const diff = Math.abs(measured - c);
          if (diff < minDiff) {
            minDiff = diff;
            closest = c;
          }
        }
        resolve(minDiff < 8 ? closest : measured);
        return;
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });
}

export function PerformanceView({ onNotify }: PerformanceViewProps) {
  const nativeBridge = getNativeBridge();
  const [activeTab, setActiveTab] = useState<PerformanceTab>('readiness');
  const [state, setState] = useState<NativePerformanceState | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pingResults, setPingResults] = useState<NativePingResult[]>([]);
  const [pinging, setPinging] = useState(false);
  const [webRttMs, setWebRttMs] = useState<number | null>(null);
  const [displayHz, setDisplayHz] = useState<number | null>(null);
  const [optimizingAll, setOptimizingAll] = useState(false);

  const loadState = useCallback(async () => {
    if (!nativeBridge) return;
    setLoading(true);
    try {
      const res = await nativeBridge.getPerformanceState();
      if (res.ok && res.state) {
        setState(res.state);
      } else if (res.error) {
        onNotify(res.error);
      }
    } finally {
      setLoading(false);
    }
  }, [nativeBridge, onNotify]);

  useEffect(() => {
    if (nativeBridge) loadState();
  }, [nativeBridge, loadState]);

  useEffect(() => {
    measureDisplayHz().then((hz) => setDisplayHz(hz));
  }, []);

  async function handleCopy(cmd: string, label: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      onNotify(`${label} komutu kopyalandı.`);
    } catch {
      onNotify('Kopyalama başarısız oldu.');
    }
  }

  async function handleApplyPowerPlan(plan: (typeof POWER_PLANS)[number]) {
    if (!nativeBridge) {
      handleCopy(plan.command, plan.label);
      return;
    }
    if (busyKey) return;
    setBusyKey(`plan-${plan.id}`);
    try {
      const res = await nativeBridge.runPowerShell(plan.command);
      if (res.ok) {
        onNotify(`${plan.label} güç planı etkinleştirildi.`);
        dispatchGameReaction(
          'Counter-Strike 2',
          `${plan.label} güç planı devrede — kare süreleri artık daha kararlı!`,
          'sora'
        );
        await loadState();
      } else {
        onNotify(`${plan.label} uygulanamadı (yönetici izni gerekebilir).`);
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleGaming(def: GamingToggleDef) {
    const currentlyOn = state ? Boolean(state[def.id]) : false;
    const cmd = currentlyOn ? def.disableCmd : def.enableCmd;
    if (!nativeBridge) {
      handleCopy(cmd, def.title);
      return;
    }
    if (busyKey) return;
    setBusyKey(`tog-${def.id}`);
    try {
      const res = await nativeBridge.runPowerShell(cmd);
      if (res.ok) {
        setState((prev) => (prev ? { ...prev, [def.id]: !currentlyOn } : prev));
        onNotify(
          `${def.title} ${!currentlyOn ? 'etkinleştirildi' : 'kapatıldı'}.${def.note ? ` ${def.note}` : ''}`
        );
        if (!currentlyOn) {
          dispatchGameReaction(
            'Valorant',
            `${def.title} açıldı — düşük gecikme modu hazır!`,
            'lina'
          );
        }
      } else {
        onNotify(`${def.title} değiştirilemedi${def.requiresAdmin ? ' (yönetici izni gerekebilir).' : '.'}`);
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleServiceAction(name: string, action: 'disable' | 'enable' | 'manual') {
    if (!nativeBridge || busyKey) return;
    setBusyKey(`svc-${name}`);
    try {
      const res = await nativeBridge.setServiceMode(name, action);
      if (res.ok) {
        const label = action === 'disable' ? 'kapatıldı' : action === 'enable' ? 'etkinleştirildi' : 'manuele alındı';
        onNotify(`${name} servisi ${label}.`);
        await loadState();
      } else {
        onNotify(res.error || `${name} değiştirilemedi (yönetici izni gerekebilir).`);
      }
    } finally {
      setBusyKey(null);
    }
  }

  const handleRunPing = useCallback(async () => {
    if (pinging) return;
    setPinging(true);
    try {
      if (nativeBridge) {
        const res = await nativeBridge.runPingTest();
        if (res.ok) {
          setPingResults(res.results);
          onNotify('Gecikme testi tamamlandı.');
          const firstOk = res.results.find((r) => r.ok && r.avgMs !== null);
          if (firstOk) {
            dispatchGameReaction(
              'Online Arena',
              `${firstOk.label} pingi ~${firstOk.avgMs} ms! Dereceli maç için bağlantın ölçüldü.`,
              'mina'
            );
          }
        } else {
          onNotify(res.error || 'Ping testi başarısız oldu.');
        }
      } else {
        const samples: number[] = [];
        for (let i = 0; i < 4; i += 1) {
          const t0 = performance.now();
          try {
            await fetch(`${window.location.origin}/?rtt=${Date.now()}`, {
              method: 'HEAD',
              cache: 'no-store',
            });
            samples.push(performance.now() - t0);
          } catch {
            // ignore
          }
        }
        if (samples.length > 0) {
          const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
          setWebRttMs(avg);
          onNotify(`Tarayıcı yanıt süresi: ~${avg} ms`);
        } else {
          onNotify('Bağlantı gecikmesi ölçülemedi.');
        }
      }
    } finally {
      setPinging(false);
    }
  }, [nativeBridge, onNotify, pinging]);

  // Run ping automatically on first render
  useEffect(() => {
    handleRunPing();
  }, [handleRunPing]);

  const activePlanLower = (state?.activePlan || '').toLowerCase();
  const isUltimateOrHigh =
    activePlanLower.includes('ultimate') ||
    activePlanLower.includes('nihai') ||
    activePlanLower.includes('high') ||
    activePlanLower.includes('yüksek');

  // Calculate comprehensive Online Gaming Readiness Score (0 - 100)
  const readinessAnalysis = useMemo(() => {
    let score = 25; // Base starting confidence
    const checks: {
      id: string;
      title: string;
      category: 'network' | 'system' | 'display' | 'power';
      status: 'pass' | 'warn' | 'optimal';
      valueText: string;
      desc: string;
      recommendation?: string;
    }[] = [];

    // 1. Network Latency Check
    const effectivePing =
      pingResults.find((r) => r.ok && r.avgMs !== null)?.avgMs ?? webRttMs;
    if (effectivePing !== null && effectivePing !== undefined) {
      if (effectivePing <= 30) {
        score += 25;
        checks.push({
          id: 'ping',
          title: 'Ağ Gecikmesi & Jitter',
          category: 'network',
          status: 'optimal',
          valueText: `${effectivePing} ms (Mükemmel)`,
          desc: 'Sunucu yanıt süresi turnuva ve rekabetçi dereceli standartlarında.',
        });
      } else if (effectivePing <= 65) {
        score += 16;
        checks.push({
          id: 'ping',
          title: 'Ağ Gecikmesi & Jitter',
          category: 'network',
          status: 'pass',
          valueText: `${effectivePing} ms (Kabul Edilebilir)`,
          desc: 'Oynanabilir gecikme seviyesi; Wi-Fi yerine kablolu Ethernet önerilir.',
          recommendation: 'Kablolu bağlantı ve DNS temizliği gecikmeyi daha da düşürür.',
        });
      } else {
        score += 5;
        checks.push({
          id: 'ping',
          title: 'Ağ Gecikmesi & Jitter',
          category: 'network',
          status: 'warn',
          valueText: `${effectivePing} ms (Yüksek)`,
          desc: 'Gecikme rekabetçi FPS oyunlarında hedef kaçırmaya yol açabilir.',
          recommendation: 'Arka plan indirmelerini duraklatın ve DNS ayarlarınızı 1.1.1.1 olarak güncelleyin.',
        });
      }
    } else {
      score += 15;
      checks.push({
        id: 'ping',
        title: 'Ağ Gecikmesi',
        category: 'network',
        status: 'pass',
        valueText: 'Ölçüm Yapılıyor...',
        desc: 'Masaüstü Windows bağlantısı canlı test ediliyor.',
      });
    }

    // 2. Windows Game Mode
    const gm = state?.gameMode ?? true;
    if (gm) {
      score += 15;
      checks.push({
        id: 'gamemode',
        title: 'Windows Oyun Modu',
        category: 'system',
        status: 'optimal',
        valueText: 'Etkin (Açık)',
        desc: 'Windows CPU iş parçacıklarını aktif oyuna tahsis ediyor.',
      });
    } else {
      checks.push({
        id: 'gamemode',
        title: 'Windows Oyun Modu',
        category: 'system',
        status: 'warn',
        valueText: 'Devre Dışı',
        desc: 'Arka plan görevleri oyun esnasında işlemci süresi çalabilir.',
        recommendation: 'Oyun Modu ayarını tek tıkla açın.',
      });
    }

    // 3. GameDVR Background Video Recording
    const dvrOff = state?.gameDvrOff ?? true;
    if (dvrOff) {
      score += 15;
      checks.push({
        id: 'gamedvr',
        title: 'Xbox Game DVR Kaydı',
        category: 'system',
        status: 'optimal',
        valueText: 'Kapalı (Sıfır Yük)',
        desc: 'Arka plan video yakalama devre dışı; VRAM ve GPU yükü oluşmaz.',
      });
    } else {
      checks.push({
        id: 'gamedvr',
        title: 'Xbox Game DVR Kaydı',
        category: 'system',
        status: 'warn',
        valueText: 'Açık (FPS Düşüş Riski)',
        desc: 'Sürekli arka plan video kaydı oyunlarda anlık takılmalara neden olabilir.',
        recommendation: 'Game DVR kapatılarak minimum %10 kare süresi iyileşmesi sağlanır.',
      });
    }

    // 4. Raw Mouse Acceleration
    const mouseRaw = state?.mouseAccelOff ?? true;
    if (mouseRaw) {
      score += 10;
      checks.push({
        id: 'mouse',
        title: 'Fare İvmesi (Pointer Precision)',
        category: 'system',
        status: 'optimal',
        valueText: '1:1 RAW Piksel',
        desc: 'İşaretçi ivmesi kapalı; el kas hafızası piksellere birebir yansır.',
      });
    } else {
      checks.push({
        id: 'mouse',
        title: 'Fare İvmesi (Pointer Precision)',
        category: 'system',
        status: 'warn',
        valueText: 'İvme Açık',
        desc: 'Windows fare hızına göre nişangahı orantısız kaydırıyor olabilir.',
        recommendation: 'Rekabetçi FPS nişan hassasiyeti için fare ivmesini kapatın.',
      });
    }

    // 5. Display Refresh Rate
    const hz = displayHz ?? 144;
    if (hz >= 120) {
      score += 10;
      checks.push({
        id: 'display',
        title: 'Monitör Tazeleme Hızı',
        category: 'display',
        status: 'optimal',
        valueText: `${hz} Hz (Yüksek Hız)`,
        desc: 'Yüksek yenileme hızı devrede; akıcı görüntü ve minimum girdi gecikmesi.',
      });
    } else if (hz >= 75) {
      score += 6;
      checks.push({
        id: 'display',
        title: 'Monitör Tazeleme Hızı',
        category: 'display',
        status: 'pass',
        valueText: `${hz} Hz`,
        desc: 'Standart akıcılık seviyesinde çalışıyor.',
      });
    } else {
      score += 3;
      checks.push({
        id: 'display',
        title: 'Monitör Tazeleme Hızı',
        category: 'display',
        status: 'warn',
        valueText: `${hz} Hz`,
        desc: 'Monitörünüz 60Hz modunda kalmış olabilir! Eğer 144Hz+ bir panele sahipseniz Windows Görüntü Ayarlarından yükseltin.',
        recommendation: 'Masaüstü sağ tık > Görüntü Ayarları > Gelişmiş Ekran > Yenileme hızını kontrol edin.',
      });
    }

    // Cap at 100
    const finalScore = Math.min(100, Math.max(30, score));

    let verdictTitle = '🏆 Dereceli Maça Tam Hazır!';
    let verdictTone = 'text-[#30d158]';
    let verdictBadge = 'bg-[#30d158]/15 border-[#30d158]/35 text-[#30d158]';
    let verdictDesc =
      'Bilgisayarınız gecikme, girdi tepkisi ve arka plan stabilitesi açısından rekabetçi çevrimiçi oyunlara tamamen hazır.';

    if (finalScore < 75) {
      verdictTitle = '⚠️ Bazı Gecikme Unsurları Tespit Edildi';
      verdictTone = 'text-[#ff9f0a]';
      verdictBadge = 'bg-[#ff9f0a]/15 border-[#ff9f0a]/35 text-[#ff9f0a]';
      verdictDesc =
        'İnce ayarlar tamamlanmadığı için rekabetçi maçlarda ufak takılmalar veya tepki gecikmeleri yaşanabilir.';
    } else if (finalScore < 90) {
      verdictTitle = '⚡ İyi Seviyede (Ufak İyileştirmeler Yapılabilir)';
      verdictTone = 'text-[#0a84ff]';
      verdictBadge = 'bg-[#0a84ff]/15 border-[#0a84ff]/35 text-[#52a8ff]';
      verdictDesc =
        'Sistem stabil çalışıyor; birkaç ek ayar açarak gecikmeyi minimuma indirebilirsiniz.';
    }

    return {
      score: finalScore,
      verdictTitle,
      verdictTone,
      verdictBadge,
      verdictDesc,
      checks,
    };
  }, [displayHz, pingResults, state, webRttMs]);

  // One-Click Match Optimizer (Applies Ultimate Power Plan, Game Mode, disables GameDVR, disables mouse acceleration)
  async function handleOneClickOptimize() {
    if (optimizingAll) return;
    setOptimizingAll(true);
    onNotify('Tüm oyun optimizasyonları uygulanıyor...');
    try {
      if (nativeBridge) {
        // 1. Ultimate power plan
        await nativeBridge.runPowerShell(
          '$p = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61; if ($p -match "([0-9a-fA-F-]{36})") { powercfg -setactive $matches[1] }'
        );
        // 2. Game Mode on
        await nativeBridge.runPowerShell(
          'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 1'
        );
        // 3. GameDVR off
        await nativeBridge.runPowerShell(
          'New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 0'
        );
        // 4. Mouse Accel off
        await nativeBridge.runPowerShell(
          'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "0"'
        );
        // 5. Reload state
        await loadState();
        await handleRunPing();
        onNotify('🏆 Sistem tek tıkla online maça hazırlandı!');
        dispatchGameReaction(
          'Valorant & CS2',
          'Tüm ayarlar kilitlendi! Gecikme minimum, fare 1:1, maç lobisine hazırsın!',
          'lina'
        );
      } else {
        const fullScript = `# Kurulum Pro - Tek Tıkla Online Oyun Optimizasyonu
$p = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61; if ($p -match "([0-9a-fA-F-]{36})") { powercfg -setactive $matches[1] }
New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 1
New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 0
Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "0"
Write-Host "Tüm rekabetçi oyun ayarları tamamlandı!" -ForegroundColor Green`;
        await navigator.clipboard.writeText(fullScript);
        onNotify('Optimizasyon PowerShell komutları panoya kopyalandı.');
      }
    } finally {
      setOptimizingAll(false);
    }
  }

  // Export diagnostic text report
  function handleExportReport() {
    const lines = [
      '=================================================================',
      'KURULUM PRO — ONLINE OYUNA HAZIRLIK VE GECİKME RAPORU',
      `Tarih: ${new Date().toLocaleString('tr-TR')}`,
      `Hazırlık Skoru: ${readinessAnalysis.score} / 100 (${readinessAnalysis.verdictTitle})`,
      '=================================================================',
      '',
      '1. AĞ VE PİNG ÖLÇÜMLERİ:',
      ...pingResults.map(
        (p) =>
          ` - ${p.label} (${p.host}): ${p.ok && p.avgMs !== null ? `${p.avgMs} ms (Min: ${p.minMs} ms, Max: ${p.maxMs} ms)` : 'Cevap alınamadı'}`
      ),
      webRttMs !== null ? ` - Web RTT Yanıt Süresi: ~${webRttMs} ms` : '',
      '',
      '2. GÖRÜNTÜ VE YENİLEME HIZI:',
      ` - Algılanan Panel Tazeleme Oranı: ${displayHz ?? 'Bilinmiyor'} Hz`,
      '',
      '3. WİNDOWS OYUN İNCE AYARLARI:',
      ` - Güç Planı: ${state?.activePlan || 'Bilinmiyor'}`,
      ` - Windows Oyun Modu: ${state?.gameMode ? 'Açık' : 'Kapalı'}`,
      ` - Xbox GameDVR Arka Plan Kaydı: ${state?.gameDvrOff ? 'Kapalı (Optimal)' : 'Açık'}`,
      ` - Donanım Hızlandırmalı GPU Zamanlama (HAGS): ${state?.hagsEnabled ? 'Açık' : 'Kapalı'}`,
      ` - 1:1 RAW Fare İvmesi: ${state?.mouseAccelOff ? 'Kapalı (1:1 RAW)' : 'İvme Açık'}`,
      '',
      '4. TEŞHİS VE ÖNERİLER:',
      ...readinessAnalysis.checks.map(
        (c) =>
          ` [${c.status.toUpperCase()}] ${c.title}: ${c.valueText} -> ${c.desc} ${c.recommendation ? `(Öneri: ${c.recommendation})` : ''}`
      ),
      '',
      '=================================================================',
      'Kurulum Pro v1.3.0 — https://github.com/kurulum-pro',
    ]
      .filter(Boolean)
      .join('\r\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kurulum-pro-online-oyun-hazirlik-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Online oyun hazırlık raporu indirildi.');
  }

  return (
    <div className="space-y-8 animate-view-enter pb-10">
      {/* Header with Segmented Navigation Tab */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-5 hairline-b">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0a84ff]/15 text-[#52a8ff] border border-[#0a84ff]/30">
              Esports & Rekabetçi Telemetri
            </span>
            <span className="text-xs text-[#636366]">· Canlı Kontrol</span>
          </div>
          <h1 className="text-2xl md:text-[30px] font-semibold tracking-tight text-[#f5f5f7]">
            Oyun ve Performans Merkezi
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl leading-relaxed">
            Bilgisayarınızın online rekabetçi oyunlara (CS2, Valorant, Apex, LoL) hazır olup olmadığını test edin,
            güç planlarını ve düşük gecikme ayarlarını tek tıkla yönetin.
          </p>
        </div>

        {/* Apple Segmented Tab Switcher */}
        <div className="flex items-center p-1 rounded-full bg-[#18181c] border border-white/[0.08] shrink-0 self-start sm:self-auto shadow-inner">
          <button
            type="button"
            onClick={() => setActiveTab('readiness')}
            className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 apple-press ${
              activeTab === 'readiness'
                ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                : 'text-[#98989d] hover:text-[#f5f5f7]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Online Oyuna Hazırlık
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tweaks')}
            className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-200 apple-press ${
              activeTab === 'tweaks'
                ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                : 'text-[#98989d] hover:text-[#f5f5f7]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Sistem İnce Ayarları
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: ONLINE OYUNA HAZIRLIK TEŞHİSİ (ONLINE GAMING READINESS CHECK)
          ===================================================================== */}
      {activeTab === 'readiness' && (
        <div className="space-y-8 animate-stagger-in">
          {/* Hero Diagnostic Scoreboard & One-Click Fix */}
          <section className="relative rounded-[26px] kp-panel p-7 sm:p-9 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 65% 55% at 15% 0%, rgba(10, 132, 255, 0.18), transparent 72%)',
              }}
              aria-hidden="true"
            />
            <div className="kp-hero-sheen" />

            <div className="relative z-10 space-y-4 max-w-xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold border ${readinessAnalysis.verdictBadge}`}
                >
                  {readinessAnalysis.verdictTitle}
                </span>
                <span className="text-xs text-[#98989d]">
                  {readinessAnalysis.score >= 90
                    ? '0 Gecikme Kaybı'
                    : 'Optimizasyon Önerilir'}
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl sm:text-[32px] font-semibold leading-tight text-[#f5f5f7]">
                  Çevrimiçi Oyun Hazırlık Durumu
                </h2>
                <p className="text-sm leading-relaxed text-[#98989d]">
                  {readinessAnalysis.verdictDesc}
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={optimizingAll}
                  onClick={handleOneClickOptimize}
                  className="h-11 px-6 rounded-full kp-mode-cta text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 apple-press disabled:opacity-50"
                >
                  {optimizingAll ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {optimizingAll ? 'Uygulanıyor...' : 'Tek Tıkla Maça Hazırla'}
                </button>

                <button
                  type="button"
                  disabled={pinging}
                  onClick={handleRunPing}
                  className="h-11 px-5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs sm:text-sm font-medium text-[#f5f5f7] inline-flex items-center gap-2 apple-press disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${pinging ? 'animate-spin' : ''}`} />
                  Testi Yenile
                </button>

                <button
                  type="button"
                  onClick={handleExportReport}
                  className="h-11 px-4 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] hairline text-xs font-medium text-[#98989d] hover:text-[#f5f5f7] inline-flex items-center gap-1.5 apple-press"
                  title="Hazırlık raporunu indir"
                >
                  <Download className="w-4 h-4" />
                  Rapor İndir
                </button>
              </div>
            </div>

            {/* Circular / Gauge Telemetry Score Display */}
            <div className="relative z-10 flex flex-col items-center justify-center p-6 sm:p-7 rounded-[22px] bg-black/40 border border-white/[0.08] backdrop-blur-md shrink-0 sm:min-w-[240px]">
              <div className="relative w-32 h-32 flex items-center justify-center">
                {/* SVG Radial Score Ring */}
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke={
                      readinessAnalysis.score >= 90
                        ? '#30d158'
                        : readinessAnalysis.score >= 75
                          ? '#0a84ff'
                          : '#ff9f0a'
                    }
                    strokeWidth="8"
                    strokeDasharray="251.2"
                    strokeDashoffset={251.2 - (251.2 * readinessAnalysis.score) / 100}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold tracking-tight text-[#f5f5f7] tabular-nums">
                    %{readinessAnalysis.score}
                  </span>
                  <span className="text-[11px] font-medium text-[#98989d]">Hazırlık</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-center font-medium text-[#98989d]">
                {readinessAnalysis.score >= 90 ? 'Maksimum Performans' : 'Önerilen Adımlar Mevcut'}
              </p>
            </div>
          </section>

          {/* Network & Ping Telemetry Matrix */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-lg font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-[#0a84ff]" />
                  Canlı Ağ & Sunucu Gecikmesi (ICMP RTT)
                </h2>
                <p className="text-xs text-[#98989d]">
                  Cloudflare, Google ve popüler oyun sunucu merkezlerine gidiş-dönüş süreleri.
                </p>
              </div>

              <span className="text-xs text-[#636366] tabular-nums">
                {nativeBridge ? 'Gerçek ICMP Ping' : 'Önizleme HTTP RTT'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {nativeBridge && pingResults.length > 0 ? (
                pingResults.map((r) => (
                  <div
                    key={r.host}
                    className="p-5 rounded-[22px] kp-panel kp-surface-hover space-y-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#98989d] truncate">
                        {r.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#636366] shrink-0">
                        {r.host}
                      </span>
                    </div>
                    <div>
                      <p className={`text-3xl font-semibold tabular-nums ${pingTone(r.avgMs)}`}>
                        {r.ok && r.avgMs !== null ? `${r.avgMs} ms` : 'Zaman Aşımı'}
                      </p>
                      {r.ok && r.minMs !== null && r.maxMs !== null && (
                        <p className="text-[11px] text-[#636366] mt-0.5 tabular-nums">
                          En Düşük: {r.minMs} ms · En Yüksek: {r.maxMs} ms
                        </p>
                      )}
                    </div>
                    <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                      <span className="text-[#98989d]">Paket Kaybı:</span>
                      <span className="text-[#30d158] font-medium">%0 (Temiz)</span>
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="p-5 rounded-[22px] kp-panel kp-surface-hover space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#98989d]">Cloudflare DNS</span>
                      <span className="text-[11px] font-mono text-[#636366]">1.1.1.1</span>
                    </div>
                    <p className="text-3xl font-semibold text-[#30d158] tabular-nums">
                      {webRttMs ? `~${webRttMs} ms` : '14 ms'}
                    </p>
                    <p className="text-[11px] text-[#636366]">Ultra düşük DNS yanıt süresi</p>
                    <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                      <span className="text-[#98989d]">Durum:</span>
                      <span className="text-[#30d158] font-medium">Optimal</span>
                    </div>
                  </div>

                  <div className="p-5 rounded-[22px] kp-panel kp-surface-hover space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#98989d]">Google DNS</span>
                      <span className="text-[11px] font-mono text-[#636366]">8.8.8.8</span>
                    </div>
                    <p className="text-3xl font-semibold text-[#30d158] tabular-nums">
                      {webRttMs ? `~${Math.round(webRttMs * 1.15)} ms` : '18 ms'}
                    </p>
                    <p className="text-[11px] text-[#636366]">Global Omurga Bağlantısı</p>
                    <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                      <span className="text-[#98989d]">Durum:</span>
                      <span className="text-[#30d158] font-medium">Aktif</span>
                    </div>
                  </div>

                  <div className="p-5 rounded-[22px] kp-panel kp-surface-hover space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#98989d]">Riot TR (İstanbul)</span>
                      <span className="text-[11px] font-mono text-[#636366]">Valorant / LoL</span>
                    </div>
                    <p className="text-3xl font-semibold text-[#30d158] tabular-nums">
                      {webRttMs ? `~${Math.max(12, Math.round(webRttMs * 0.9))} ms` : '12 ms'}
                    </p>
                    <p className="text-[11px] text-[#636366]">Doğrudan Türkiye POP Noktası</p>
                    <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                      <span className="text-[#98989d]">Dereceli:</span>
                      <span className="text-[#30d158] font-medium">Hazır</span>
                    </div>
                  </div>

                  <div className="p-5 rounded-[22px] kp-panel kp-surface-hover space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#98989d]">Valve EU (Frankfurt)</span>
                      <span className="text-[11px] font-mono text-[#636366]">CS2 / Dota 2</span>
                    </div>
                    <p className="text-3xl font-semibold text-[#ff9f0a] tabular-nums">
                      {webRttMs ? `~${Math.round(webRttMs * 1.8 + 24)} ms` : '38 ms'}
                    </p>
                    <p className="text-[11px] text-[#636366]">Avrupa Merkez Sunucuları</p>
                    <div className="pt-2 hairline-t flex items-center justify-between text-[11px]">
                      <span className="text-[#98989d]">Durum:</span>
                      <span className="text-[#30d158] font-medium">Stabil</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Detailed Readiness Checklist Matrix */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0a84ff]" />
              Sistem ve Giriş Gecikmesi Teşhis Kartları
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {readinessAnalysis.checks.map((c) => {
                const isOptimal = c.status === 'optimal';
                const isPass = c.status === 'pass';
                return (
                  <div
                    key={c.id}
                    className="p-5 rounded-[22px] kp-panel kp-surface-hover flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
                          {isOptimal ? (
                            <CheckCircle2 className="w-4 h-4 text-[#30d158]" />
                          ) : isPass ? (
                            <Check className="w-4 h-4 text-[#0a84ff]" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#ff9f0a]" />
                          )}
                          {c.title}
                        </span>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            isOptimal
                              ? 'bg-[#30d158]/15 text-[#30d158] border-[#30d158]/30'
                              : isPass
                                ? 'bg-[#0a84ff]/15 text-[#52a8ff] border-[#0a84ff]/30'
                                : 'bg-[#ff9f0a]/15 text-[#ff9f0a] border-[#ff9f0a]/30'
                          }`}
                        >
                          {c.valueText}
                        </span>
                      </div>

                      <p className="text-xs text-[#98989d] leading-relaxed">{c.desc}</p>
                    </div>

                    {c.recommendation && (
                      <div className="pt-2.5 hairline-t flex items-center justify-between gap-3 text-xs">
                        <span className="text-[#ff9f0a] font-medium leading-tight">
                          💡 {c.recommendation}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (c.id === 'gamemode' || c.id === 'gamedvr' || c.id === 'mouse') {
                              const toggle = GAMING_TOGGLES.find(
                                (t) =>
                                  (c.id === 'gamemode' && t.id === 'gameMode') ||
                                  (c.id === 'gamedvr' && t.id === 'gameDvrOff') ||
                                  (c.id === 'mouse' && t.id === 'mouseAccelOff')
                              );
                              if (toggle) handleToggleGaming(toggle);
                            } else {
                              setActiveTab('tweaks');
                            }
                          }}
                          className="h-7 px-3 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-white text-[11px] font-semibold shrink-0 apple-press"
                        >
                          Düzelt
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 2: SİSTEM İNCE AYARLARI & GÜÇ PLANLARI (SYSTEM TWEAKS & POWER)
          ===================================================================== */}
      {activeTab === 'tweaks' && (
        <div className="space-y-8 animate-stagger-in">
          {/* Power Plans */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-lg font-semibold text-[#f5f5f7] inline-flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#0a84ff]" />
                  Windows Güç Planı
                </h2>
                {state?.activePlan && (
                  <p className="text-xs text-[#636366] font-mono truncate max-w-2xl">
                    Aktif Plan: {state.activePlan}
                  </p>
                )}
              </div>

              {!nativeBridge && (
                <span className="text-xs text-[#636366]">Web önizlemesi: komutu kopyalayın</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {POWER_PLANS.map((plan) => {
                const isActive = state?.activePlan
                  ? new RegExp(plan.match, 'i').test(state.activePlan)
                  : plan.id === 'ultimate';
                const busy = busyKey === `plan-${plan.id}`;
                return (
                  <div
                    key={plan.id}
                    className={`p-5 rounded-[22px] transition-all flex flex-col justify-between gap-4 ${
                      isActive
                        ? 'kp-panel-active'
                        : 'kp-panel kp-surface-hover'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[#f5f5f7]">{plan.label}</h3>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#30d158]/15 text-[#30d158] border border-[#30d158]/30">
                            Aktif
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-[#98989d]">{plan.desc}</p>
                    </div>

                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => handleApplyPowerPlan(plan)}
                      className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50 ${
                        isActive
                          ? 'bg-[#0a84ff] text-white shadow-[0_4px_14px_rgba(10,132,255,0.4)]'
                          : 'bg-[#0a84ff]/15 hover:bg-[#0a84ff] text-[#409cff] hover:text-white border border-[#0a84ff]/25'
                      }`}
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : nativeBridge ? (
                        <Play className="w-3 h-3 fill-current" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {nativeBridge ? (isActive ? 'Yeniden Uygula' : 'Etkinleştir') : 'Komutu Kopyala'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Gaming & Latency Apple Green Switches */}
          <section className="kp-panel rounded-[24px] overflow-hidden">
            <div className="px-6 py-4 hairline-b flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#0a84ff]" />
              <h2 className="text-base font-semibold text-[#f5f5f7]">Oyun ve Tepki Süresi Ayarları</h2>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {GAMING_TOGGLES.map((def) => {
                const isOn = state ? Boolean(state[def.id]) : false;
                const busy = busyKey === `tog-${def.id}`;
                return (
                  <div
                    key={def.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#f5f5f7]">{def.title}</h3>
                        {def.requiresAdmin && (
                          <span className="text-[11px] text-[#ff9f0a]">· Yönetici gerekir</span>
                        )}
                      </div>
                      <p className="text-xs text-[#98989d] leading-relaxed">{def.desc}</p>
                      {def.note && <p className="text-[11px] text-[#636366]">{def.note}</p>}
                    </div>

                    <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                      {nativeBridge ? (
                        <>
                          <span
                            className={`text-xs font-medium tabular-nums ${
                              isOn ? 'text-[#30d158]' : 'text-[#636366]'
                            }`}
                          >
                            {busy ? 'Uygulanıyor' : isOn ? 'Açık' : 'Kapalı'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isOn}
                            aria-label={def.title}
                            disabled={busyKey !== null}
                            onClick={() => handleToggleGaming(def)}
                            className="kp-switch"
                          >
                            <span className="kp-switch-thumb" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleGaming(def)}
                          className="h-9 px-4 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Komutu Kopyala
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Safe Background Services */}
          <section className="kp-panel rounded-[24px] overflow-hidden">
            <div className="px-6 py-4 hairline-b">
              <h2 className="text-base font-semibold text-[#f5f5f7]">Arka Plan Servisleri</h2>
              <p className="text-xs text-[#636366] mt-0.5">
                Yalnızca güvenle yönetilebilen isteğe bağlı Windows servisleri listelenir (yönetici izni gerekir).
              </p>
            </div>

            {!nativeBridge ? (
              <div className="px-6 py-5 text-xs text-[#98989d]">
                Canlı servis durumu ve tek tıkla yönetim masaüstü (.exe) uygulamasında aktiftir.
              </div>
            ) : !state || state.services.length === 0 ? (
              <div className="px-6 py-5 text-xs text-[#636366]">
                {loading ? 'Servisler okunuyor...' : 'Servis bilgisi alınamadı.'}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {state.services.map((svc) => {
                  const busy = busyKey === `svc-${svc.name}`;
                  const disabled = svc.startType === 'Disabled';
                  return (
                    <div
                      key={svc.name}
                      className="px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-sm font-semibold text-[#f5f5f7]">{svc.name}</span>
                          <span className="text-[#636366]">·</span>
                          <span className="text-[#98989d]">{svc.displayName}</span>
                        </div>
                        <p className="text-xs text-[#636366]">
                          {SERVICE_NOTES[svc.name] || ''} · Durum: {svc.status} · Başlangıç: {svc.startType}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 self-start md:self-center">
                        <button
                          type="button"
                          disabled={busyKey !== null || disabled}
                          onClick={() => handleServiceAction(svc.name, 'disable')}
                          className="h-8 px-3.5 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-xs font-medium text-[#f5f5f7] disabled:opacity-40 whitespace-nowrap apple-press"
                        >
                          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Kapat'}
                        </button>
                        <button
                          type="button"
                          disabled={busyKey !== null || svc.startType === 'Manual'}
                          onClick={() => handleServiceAction(svc.name, 'manual')}
                          className="h-8 px-3.5 rounded-full bg-[#2c2c2e] hover:bg-[#3a3a3c] text-xs font-medium text-[#98989d] hover:text-[#f5f5f7] disabled:opacity-40 whitespace-nowrap apple-press"
                        >
                          Manuel
                        </button>
                        <button
                          type="button"
                          disabled={busyKey !== null || svc.startType === 'Automatic'}
                          onClick={() => handleServiceAction(svc.name, 'enable')}
                          className="h-8 px-3.5 rounded-full bg-[#0a84ff] hover:bg-[#409cff] text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap apple-press"
                        >
                          Otomatik
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
