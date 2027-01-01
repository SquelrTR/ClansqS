import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Gauge,
  Loader2,
  Play,
  RefreshCw,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  getNativeBridge,
  type NativePerformanceState,
  type NativePingResult,
} from '../utils/native';

interface PerformanceViewProps {
  onNotify: (msg: string) => void;
}

const POWER_PLANS = [
  {
    id: 'ultimate',
    label: 'Nihai Performans',
    desc: 'Masaüstü PC ve oyun için en düşük işlemci uyku gecikmesi.',
    match: 'ultimate|nihai|e9a42b02',
    command:
      '$p = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61; if ($p -match "([0-9a-fA-F-]{36})") { powercfg -setactive $matches[1] }',
  },
  {
    id: 'high',
    label: 'Yüksek Performans',
    desc: 'Tutarlı yüksek frekans ve hızlı sistem yanıtı.',
    match: 'high performance|yüksek performans|8c5e7fda',
    command: 'powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  },
  {
    id: 'balanced',
    label: 'Dengeli',
    desc: 'Günlük kullanım ve dizüstü bilgisayarlar için optimum denge.',
    match: 'balanced|dengeli|381b4222',
    command: 'powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e',
  },
  {
    id: 'saver',
    label: 'Güç Tasarrufu',
    desc: 'Pil ömrünü uzatır, fan sesini ve ısıyı düşürür.',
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
    desc: 'Oyun sırasında arka plan güncellemelerini ve bildirimleri sınırlar.',
    enableCmd:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 1',
    disableCmd:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Type DWord -Value 0',
  },
  {
    id: 'gameDvrOff',
    title: 'Arka Plan Oyun Kaydını Kapat (Game DVR)',
    desc: 'Kullanılmayan arka plan video kaydını kapatarak FPS düşüşlerini azaltır.',
    enableCmd:
      'New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 0',
    disableCmd:
      'New-Item -Path "HKCU:\\System\\GameConfigStore" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Type DWord -Value 1',
  },
  {
    id: 'hagsEnabled',
    title: 'Donanım Hızlandırmalı GPU Zamanlama (HAGS)',
    desc: 'Modern ekran kartlarında VRAM yönetimini GPU’ya devreder.',
    enableCmd:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Type DWord -Value 2',
    disableCmd:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Type DWord -Value 1',
    requiresAdmin: true,
    note: 'Değişiklik yeniden başlatma sonrası aktif olur.',
  },
  {
    id: 'mouseAccelOff',
    title: 'Fare İvmesini Kapat (1:1 Raw)',
    desc: 'İşaretçi hassasiyetini artır ayarını kapatıp birebir fare tepkisi sağlar.',
    enableCmd:
      'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "0"',
    disableCmd:
      'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "1"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "6"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold2" -Value "10"',
  },
];

const SERVICE_NOTES: Record<string, string> = {
  SysMain: 'Eski adıyla Superfetch; SSD sistemlerde kapatılabilir.',
  DiagTrack: 'Windows telemetri ve tanılama veri toplama servisi.',
  XblAuthManager: 'Xbox hesabı kullanmıyorsanız manuel veya kapalı kalabilir.',
  MapsBroker: 'İndirilen çevrimdışı harita yöneticisi servisi.',
};

function pingTone(ms: number | null): string {
  if (ms === null) return 'text-[#6c7587]';
  if (ms <= 25) return 'text-[#22c55e]';
  if (ms <= 65) return 'text-[#f59e0b]';
  return 'text-[#ef4444]';
}

export function PerformanceView({ onNotify }: PerformanceViewProps) {
  const nativeBridge = getNativeBridge();
  const [state, setState] = useState<NativePerformanceState | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pingResults, setPingResults] = useState<NativePingResult[]>([]);
  const [pinging, setPinging] = useState(false);
  const [webRttMs, setWebRttMs] = useState<number | null>(null);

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

  async function handleRunPing() {
    if (pinging) return;
    setPinging(true);
    try {
      if (nativeBridge) {
        const res = await nativeBridge.runPingTest();
        if (res.ok) {
          setPingResults(res.results);
          onNotify('Gecikme testi tamamlandı.');
        } else {
          onNotify(res.error || 'Ping testi başarısız oldu.');
        }
      } else {
        // Real browser HTTP latency probe against own origin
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
  }

  const activePlanLower = (state?.activePlan || '').toLowerCase();

  return (
    <div className="space-y-8 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#f4f6fa]">
            Oyun ve Performans Merkezi
          </h1>
          <p className="text-sm text-[#9ba4b5] max-w-2xl">
            {nativeBridge
              ? 'Güç planı, Oyun Modu, GPU zamanlama, arka plan servisleri ve gerçek ICMP gecikme ölçümünü tek yerden yönetin.'
              : 'Masaüstü (.exe) uygulamasında ayarlar doğrudan uygulanır; web önizlemesinde komutları kopyalayıp PowerShell’de çalıştırabilirsiniz.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {nativeBridge && (
            <button
              type="button"
              disabled={loading}
              onClick={loadState}
              className="h-9 px-3.5 rounded-xl bg-[#1a1f28] hover:bg-[#222834] hairline text-xs font-medium text-[#f4f6fa] inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Durumu Yenile
            </button>
          )}
          <button
            type="button"
            disabled={pinging}
            onClick={handleRunPing}
            className="h-9 px-4 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50"
          >
            {pinging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            {pinging ? 'Ölçülüyor...' : 'Ping Testi'}
          </button>
        </div>
      </div>

      {/* Ping Test Results */}
      {(pingResults.length > 0 || webRttMs !== null) && (
        <section className="kp-surface rounded-2xl overflow-hidden">
          <div className="px-6 py-4 hairline-b flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#f4f6fa]">Ağ Gecikme Sonuçları</h2>
            <span className="text-xs text-[#6c7587]">
              {nativeBridge ? '4 paket ICMP ortalaması' : 'Sunucu HTTP yanıt süresi'}
            </span>
          </div>
          {nativeBridge ? (
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06]">
              {pingResults.map((r) => (
                <div key={r.host} className="p-5 space-y-1">
                  <p className="text-xs text-[#9ba4b5]">
                    {r.label} · <span className="font-mono text-[#6c7587]">{r.host}</span>
                  </p>
                  <p className={`text-2xl font-semibold tabular-nums ${pingTone(r.avgMs)}`}>
                    {r.ok && r.avgMs !== null ? `${r.avgMs} ms` : 'Yanıt yok'}
                  </p>
                  {r.ok && r.minMs !== null && r.maxMs !== null && (
                    <p className="text-xs text-[#6c7587] tabular-nums">
                      En düşük {r.minMs} ms · En yüksek {r.maxMs} ms
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 space-y-1">
              <p className="text-xs text-[#9ba4b5]">Önizleme Sunucusu RTT</p>
              <p className={`text-2xl font-semibold tabular-nums ${pingTone(webRttMs)}`}>
                {webRttMs} ms
              </p>
              <p className="text-xs text-[#6c7587]">
                1.1.1.1 / 8.8.8.8 gerçek ICMP ping testi masaüstü (.exe) uygulamasında yapılır.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Power Plans */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-lg font-semibold text-[#f4f6fa] inline-flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#3b82f6]" />
              Güç Planı
            </h2>
            {state?.activePlan && (
              <p className="text-xs text-[#6c7587] font-mono truncate max-w-2xl">
                {state.activePlan}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {POWER_PLANS.map((plan) => {
            const isActive =
              Boolean(activePlanLower) && new RegExp(plan.match, 'i').test(activePlanLower);
            const busy = busyKey === `plan-${plan.id}`;
            return (
              <div
                key={plan.id}
                className={`p-5 rounded-2xl flex flex-col justify-between gap-4 transition-colors ${
                  isActive
                    ? 'bg-[#162033] border border-[#3b82f6]/55'
                    : 'kp-surface kp-surface-hover'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">{plan.label}</h3>
                    {isActive && (
                      <span className="text-[11px] font-medium text-[#60a5fa] shrink-0">Etkin</span>
                    )}
                  </div>
                  <p className="text-xs text-[#9ba4b5] leading-relaxed">{plan.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => handleApplyPowerPlan(plan)}
                  className={`h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap apple-press disabled:opacity-50 ${
                    isActive
                      ? 'bg-[#3b82f6] text-white'
                      : 'bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa]'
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

      {/* Gaming & Latency Switches */}
      <section className="kp-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 hairline-b flex items-center gap-2">
          <Gauge className="w-4 h-4 text-[#3b82f6]" />
          <h2 className="text-base font-semibold text-[#f4f6fa]">Oyun ve Tepki Süresi Ayarları</h2>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {GAMING_TOGGLES.map((def) => {
            const isOn = state ? Boolean(state[def.id]) : null;
            const busy = busyKey === `tog-${def.id}`;
            return (
              <div
                key={def.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1a1f28]/60 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#f4f6fa]">{def.title}</h3>
                    {def.requiresAdmin && (
                      <span className="text-[11px] text-[#f59e0b]">Yönetici gerekir</span>
                    )}
                  </div>
                  <p className="text-xs text-[#9ba4b5] leading-relaxed">{def.desc}</p>
                  {def.note && <p className="text-[11px] text-[#6c7587]">{def.note}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  {nativeBridge && isOn !== null && (
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        isOn ? 'text-[#22c55e]' : 'text-[#6c7587]'
                      }`}
                    >
                      {isOn ? 'Açık' : 'Kapalı'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => handleToggleGaming(def)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap apple-press inline-flex items-center gap-1.5 disabled:opacity-50 ${
                      isOn
                        ? 'bg-[#222834] hover:bg-[#2c3444] text-[#f4f6fa]'
                        : 'bg-[#3b82f6] hover:bg-[#60a5fa] text-white'
                    }`}
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {nativeBridge ? (isOn ? 'Kapat' : 'Aç') : 'Komutu Kopyala'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Safe Background Services */}
      <section className="kp-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 hairline-b">
          <h2 className="text-base font-semibold text-[#f4f6fa]">Arka Plan Servisleri</h2>
          <p className="text-xs text-[#6c7587] mt-0.5">
            Yalnızca güvenle yönetilebilen isteğe bağlı Windows servisleri listelenir (yönetici izni gerekir).
          </p>
        </div>

        {!nativeBridge ? (
          <div className="px-6 py-5 text-xs text-[#9ba4b5]">
            Canlı servis durumu ve tek tıkla yönetim masaüstü (.exe) uygulamasında aktiftir.
          </div>
        ) : !state || state.services.length === 0 ? (
          <div className="px-6 py-5 text-xs text-[#6c7587]">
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
                  className="px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#1a1f28]/60 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-sm font-semibold text-[#f4f6fa]">{svc.name}</span>
                      <span className="text-[#6c7587]">·</span>
                      <span className="text-[#9ba4b5]">{svc.displayName}</span>
                    </div>
                    <p className="text-xs text-[#6c7587]">
                      {SERVICE_NOTES[svc.name] || ''} · Durum: {svc.status} · Başlangıç: {svc.startType}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 self-start md:self-center">
                    <button
                      type="button"
                      disabled={busyKey !== null || disabled}
                      onClick={() => handleServiceAction(svc.name, 'disable')}
                      className="h-8 px-3 rounded-lg bg-[#222834] hover:bg-[#2c3444] text-xs font-medium text-[#f4f6fa] disabled:opacity-40 whitespace-nowrap apple-press"
                    >
                      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Kapat'}
                    </button>
                    <button
                      type="button"
                      disabled={busyKey !== null || svc.startType === 'Manual'}
                      onClick={() => handleServiceAction(svc.name, 'manual')}
                      className="h-8 px-3 rounded-lg bg-[#222834] hover:bg-[#2c3444] text-xs font-medium text-[#9ba4b5] hover:text-[#f4f6fa] disabled:opacity-40 whitespace-nowrap apple-press"
                    >
                      Manuel
                    </button>
                    <button
                      type="button"
                      disabled={busyKey !== null || svc.startType === 'Automatic'}
                      onClick={() => handleServiceAction(svc.name, 'enable')}
                      className="h-8 px-3 rounded-lg bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-xs font-medium text-[#4ade80] disabled:opacity-40 whitespace-nowrap apple-press"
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
  );
}
