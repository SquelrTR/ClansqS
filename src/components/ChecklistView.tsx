import { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ChecklistGroup, ChecklistItem } from '../types';

interface ChecklistViewProps {
  items: ChecklistItem[];
  completedIds: string[];
  onToggleComplete: (id: string) => void;
  onAddStep: (title: string, group: ChecklistGroup, detail: string) => void;
  onDeleteCustomStep: (id: string) => void;
  onResetProgress: () => void;
}

const GROUPS: ChecklistGroup[] = [
  'BIOS & Donanım',
  'Windows Kurulum',
  'Sürücü & Güvenlik',
  'Son Dokunuşlar',
];

export function ChecklistView({
  items,
  completedIds,
  onToggleComplete,
  onAddStep,
  onDeleteCustomStep,
  onResetProgress,
}: ChecklistViewProps) {
  const [title, setTitle] = useState('');
  const [group, setGroup] = useState<ChecklistGroup>('Son Dokunuşlar');
  const [detail, setDetail] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const validCompleted = useMemo(
    () => items.filter((item) => completedIds.includes(item.id)).length,
    [items, completedIds]
  );
  const progressPct = items.length > 0 ? Math.round((validCompleted / items.length) * 100) : 0;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    onAddStep(title.trim(), group, detail.trim() || 'Kullanıcı tarafından eklenen kontrol adımı.');
    setTitle('');
    setDetail('');
    setShowAdd(false);
  }

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 hairline-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-[#f5f5f7]">
            Format Sonrası Kontrol Listesi
          </h1>
          <p className="text-sm text-[#98989d] max-w-2xl">
            BIOS ayarlarından sistem geri yükleme noktasına kadar format sonrası hiçbir kritik adımı atlamayın.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResetProgress}
            className="h-9 px-4 rounded-full apple-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap apple-press"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            İşaretleri Sıfırla
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="h-9 px-5 rounded-full apple-btn-primary text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap apple-press shadow-[0_4px_16px_rgba(10,132,255,0.4)]"
          >
            <Plus className="w-3.5 h-3.5" />
            Adım Ekle
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="p-6 rounded-[24px] apple-card space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-white">Genel İlerleme</span>
          <span className="font-mono text-[#a1a1aa] tabular-nums font-semibold">
            {validCompleted} / {items.length} · %{progressPct}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#30d158] to-[#0a84ff] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Inline Add Custom Step Form */}
      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="p-6 rounded-[24px] apple-card space-y-3.5 animate-modal-enter"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Adım başlığı (Örn: VPN kur)"
              autoFocus
              className="sm:col-span-2 h-10 px-4 rounded-full bg-[#141416] hairline text-sm text-white placeholder:text-[#71717a] focus:border-[#0a84ff] focus:outline-none"
            />
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as ChecklistGroup)}
              className="h-10 pl-4 rounded-full bg-[#141416] hairline kp-select text-sm text-white focus:border-[#0a84ff] focus:outline-none cursor-pointer"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g} className="bg-[#141416]">
                  {g}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="Kısa açıklama veya hatırlatma notu (isteğe bağlı)"
            className="w-full h-10 px-4 rounded-full bg-[#141416] hairline text-sm text-white placeholder:text-[#71717a] focus:border-[#0a84ff] focus:outline-none"
          />
          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="h-9 px-4 rounded-full apple-btn-secondary text-xs font-medium apple-press"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-full apple-btn-primary text-white text-xs font-semibold apple-press"
            >
              Listeye Ekle
            </button>
          </div>
        </form>
      )}

      {/* Grouped Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {GROUPS.map((grp) => {
          const groupItems = items.filter((item) => item.group === grp);
          if (groupItems.length === 0) return null;
          const doneCount = groupItems.filter((i) => completedIds.includes(i.id)).length;

          return (
            <section key={grp} className="rounded-[24px] apple-card overflow-hidden">
              <div className="px-6 py-4.5 hairline-b flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">{grp}</h2>
                <span className="text-xs font-mono text-[#a1a1aa] tabular-nums">
                  {doneCount}/{groupItems.length}
                </span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {groupItems.map((step) => {
                  const done = completedIds.includes(step.id);
                  return (
                    <div
                      key={step.id}
                      className="px-6 py-4 flex items-start gap-3.5 hover:bg-white/[0.03] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleComplete(step.id)}
                        aria-label={step.title}
                        aria-pressed={done}
                        className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all apple-press ${
                          done
                            ? 'bg-[#30d158] text-black shadow-[0_2px_10px_rgba(48,209,88,0.5)]'
                            : 'border border-white/20 bg-white/[0.05] text-transparent hover:text-[#a1a1aa]'
                        }`}
                      >
                        <Check
                          key={done ? 'done' : 'todo'}
                          className={`w-3.5 h-3.5 stroke-[2.5] ${done ? 'animate-pop' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleComplete(step.id)}
                        className="flex-1 min-w-0 text-left space-y-0.5"
                      >
                        <p
                          className={`text-sm font-medium ${
                            done ? 'line-through text-[#636366]' : 'text-[#f5f5f7]'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="text-xs text-[#98989d] leading-relaxed">{step.detail}</p>
                      </button>
                      {step.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomStep(step.id)}
                          aria-label={`${step.title} sil`}
                          className="p-1.5 rounded-full text-[#636366] hover:text-[#ff453a] hover:bg-[#2c2c2e] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
