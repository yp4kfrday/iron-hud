import { Minus, Plus, X } from 'lucide-react';
import { Language } from '../types/workout';
import { t } from '../utils/i18n';
import { formatDuration } from '../utils/xp';
import { SegmentedBar } from './SegmentedBar';

interface RestTimerBarProps {
  remainingSec: number;
  totalSec: number;
  lang: Language;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

export function RestTimerBar({
  remainingSec,
  totalSec,
  lang,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const pct = totalSec > 0 ? Math.min(100, Math.max(0, (remainingSec / totalSec) * 100)) : 0;
  const isUrgent = remainingSec <= 10;

  return (
    <div
      className={`rounded-xl p-2.5 border transition-colors ${
        isUrgent ? 'hud-pill-active' : 'hud-surface'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 font-mono">
          <span
            className={`text-[10px] font-bold uppercase tracking-widest ${
              isUrgent ? 'opacity-80' : 'hud-text-muted'
            }`}
          >
            {t(lang, 'restLabel')}
          </span>
          <span className="text-lg font-bold tabular-nums tracking-tight">
            {formatDuration(remainingSec)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            className="btn-secondary h-8 px-2 rounded-lg font-mono text-[11px] font-bold flex items-center gap-0.5"
            aria-label="-15s"
          >
            <Minus className="w-3 h-3" />
            15{t(lang, 'secShort')}
          </button>
          <button
            type="button"
            onClick={() => onAdjust(15)}
            className="btn-secondary h-8 px-2 rounded-lg font-mono text-[11px] font-bold flex items-center gap-0.5"
            aria-label="+15s"
          >
            <Plus className="w-3 h-3" />
            15{t(lang, 'secShort')}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="btn-secondary h-8 w-8 rounded-lg flex items-center justify-center"
            aria-label="Skip rest"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isUrgent ? (
        <div className="h-1.5 w-full rounded-full bg-current/20 overflow-hidden">
          <div className="h-full bg-current transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      ) : (
        <SegmentedBar percent={pct} segments={24} heightClass="h-1.5" />
      )}
    </div>
  );
}
