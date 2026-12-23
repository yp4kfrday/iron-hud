import { ChevronRight, Dumbbell, Trash2 } from 'lucide-react';
import { Language, WorkoutSession } from '../types/workout';
import { formatRussianDate } from '../utils/export';
import { t } from '../utils/i18n';
import { formatDuration } from '../utils/xp';

interface HistoryViewProps {
  history: WorkoutSession[];
  lang: Language;
  onSelectSession: (session: WorkoutSession) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function HistoryView({
  history,
  lang,
  onSelectSession,
  onDeleteSession,
}: HistoryViewProps) {
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';

  return (
    <div className="space-y-3.5 pb-24">
      <header className="flex items-center justify-between pb-2 border-b hud-border">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
            {t(lang, 'historySubtitle')}
          </div>
          <h1 className="text-base font-bold hud-text tracking-tight mt-0.5">
            {t(lang, 'historyTitle')}
          </h1>
        </div>
        <span className="hud-pill-active font-mono text-xs font-bold rounded-lg px-2 py-0.5 tabular-nums">
          {String(history.length).padStart(2, '0')}
        </span>
      </header>

      {history.length === 0 ? (
        <div className="hud-surface rounded-2xl p-8 text-center space-y-2">
          <Dumbbell className="w-6 h-6 hud-text-muted mx-auto" />
          <div className="font-mono text-xs font-bold uppercase tracking-wider hud-text-secondary">
            {t(lang, 'historyEmptyTitle')}
          </div>
          <p className="text-xs hud-text-muted">{t(lang, 'historyEmptyDesc')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {history.map((session, idx) => (
            <div
              key={session.id}
              className="hud-surface rounded-2xl hover:border-[var(--border-hover)] transition-colors p-3 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => onSelectSession(session)}
                className="flex-1 text-left min-w-0 space-y-1.5"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] hud-text-muted tabular-nums">
                    {String(history.length - idx).padStart(2, '0')}.
                  </span>
                  <span className="text-sm font-bold hud-text truncate">{session.title}</span>
                  {session.analysis && (
                    <span className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md hud-subtle hud-text-secondary">
                      {session.analysis.mode === 'ai'
                        ? t(lang, 'aiBadge')
                        : t(lang, 'analysisBadge')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 font-mono text-[11px] hud-text-muted tabular-nums flex-wrap">
                  <span>{formatRussianDate(session.finishedAt || session.startedAt)}</span>
                  <span>{formatDuration(session.durationSec)}</span>
                  <span>
                    {session.totalTonnage.toLocaleString(locale)} {t(lang, 'kgUnit')}
                  </span>
                  <span>
                    {session.totalSets} {t(lang, 'setsShort')}
                  </span>
                  <span className="hud-emerald font-bold">+{session.xpEarned} XP</span>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  className="w-8 h-8 hud-text-muted hover:hud-text flex items-center justify-center"
                  aria-label="Delete session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSession(session)}
                  className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
                  aria-label="Open report"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
