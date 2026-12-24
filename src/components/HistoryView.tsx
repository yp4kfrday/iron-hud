import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  List,
  Trash2,
} from 'lucide-react';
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

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function HistoryView({
  history,
  lang,
  onSelectSession,
  onDeleteSession,
}: HistoryViewProps) {
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';
  const today = new Date();
  const todayKey = makeDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [cursorYear, setCursorYear] = useState(today.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(today.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, WorkoutSession[]>();
    for (const s of history) {
      const key = toLocalDateKey(s.finishedAt || s.startedAt);
      const existing = map.get(key);
      if (existing) existing.push(s);
      else map.set(key, [s]);
    }
    return map;
  }, [history]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(cursorYear, cursorMonth, 1);
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    // Monday-first offset: 0 = Mon .. 6 = Sun
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; key: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, key: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, key: makeDateKey(cursorYear, cursorMonth, d) });
    }
    return cells;
  }, [cursorYear, cursorMonth]);

  const monthWorkoutDaysCount = useMemo(() => {
    let count = 0;
    for (const cell of calendarCells) {
      if (cell.key && sessionsByDay.has(cell.key)) count++;
    }
    return count;
  }, [calendarCells, sessionsByDay]);

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
    setSelectedDayKey(null);
  };

  const monthTitle = new Date(cursorYear, cursorMonth, 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  const weekdays =
    lang === 'en'
      ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
      : ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  const visibleSessions =
    viewMode === 'calendar' && selectedDayKey
      ? sessionsByDay.get(selectedDayKey) ?? []
      : history;

  const renderSessionCard = (session: WorkoutSession, badgeIndex?: number) => (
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
          {badgeIndex !== undefined && (
            <span className="font-mono text-[10px] hud-text-muted tabular-nums">
              {String(badgeIndex).padStart(2, '0')}.
            </span>
          )}
          <span className="text-sm font-bold hud-text truncate">{session.title}</span>
          {session.analysis && (
            <span className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md hud-subtle hud-text-secondary">
              {session.analysis.mode === 'ai' ? t(lang, 'aiBadge') : t(lang, 'analysisBadge')}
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
  );

  return (
    <div className="space-y-3.5 pb-24 md:pb-10">
      <header className="flex items-center justify-between gap-2 pb-2 border-b hud-border">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
            {t(lang, 'historySubtitle')}
          </div>
          <h1 className="text-base font-bold hud-text tracking-tight mt-0.5">
            {t(lang, 'historyTitle')}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex rounded-lg hud-subtle p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`h-7 px-2 rounded-md font-mono text-[10px] font-bold uppercase flex items-center gap-1 ${
                viewMode === 'list' ? 'hud-pill-active' : 'hud-text-muted'
              }`}
            >
              <List className="w-3 h-3" />
              {lang === 'en' ? 'List' : 'Список'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`h-7 px-2 rounded-md font-mono text-[10px] font-bold uppercase flex items-center gap-1 ${
                viewMode === 'calendar' ? 'hud-pill-active' : 'hud-text-muted'
              }`}
            >
              <Calendar className="w-3 h-3" />
              {lang === 'en' ? 'Calendar' : 'Календарь'}
            </button>
          </div>

          <span className="hud-pill-active font-mono text-xs font-bold rounded-lg px-2 py-0.5 tabular-nums">
            {String(history.length).padStart(2, '0')}
          </span>
        </div>
      </header>

      {viewMode === 'calendar' ? (
        <div className="space-y-3">
          {/* Compact Monthly Calendar */}
          <section className="hud-surface rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center">
                <div className="font-mono text-xs font-bold uppercase tracking-wider hud-text capitalize">
                  {monthTitle}
                </div>
                <div className="font-mono text-[10px] hud-text-muted tabular-nums">
                  {lang === 'en'
                    ? `${monthWorkoutDaysCount} active days`
                    : `Активных дней: ${monthWorkoutDaysCount}`}
                </div>
              </div>

              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center font-mono text-[9px] uppercase hud-text-muted">
              {weekdays.map((wd) => (
                <span key={wd} className="py-0.5">
                  {wd}
                </span>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (cell.day === null || !cell.key) {
                  return <div key={`empty-${idx}`} className="h-10" />;
                }
                const daySessions = sessionsByDay.get(cell.key);
                const hasWorkouts = Boolean(daySessions && daySessions.length > 0);
                const isSelected = selectedDayKey === cell.key;
                const isToday = cell.key === todayKey;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() =>
                      setSelectedDayKey((prev) => (prev === cell.key ? null : cell.key))
                    }
                    className={`h-10 rounded-lg font-mono text-xs tabular-nums flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      isSelected
                        ? 'hud-pill-active font-bold'
                        : hasWorkouts
                          ? 'hud-badge-emerald font-bold'
                          : isToday
                            ? 'hud-subtle hud-text font-bold border-[var(--border-strong)]'
                            : 'hud-subtle hud-text-muted hover:hud-text'
                    }`}
                  >
                    <span className="leading-none">{cell.day}</span>
                    {hasWorkouts ? (
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    ) : (
                      <span className="h-2.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Day Filter Preview */}
          {selectedDayKey ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] uppercase tracking-wider hud-text-muted tabular-nums">
                  {selectedDayKey.split('-').reverse().join('.')} • {visibleSessions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDayKey(null)}
                  className="font-mono text-[10px] uppercase hud-text-secondary hover:hud-text"
                >
                  {lang === 'en' ? 'Clear day' : 'Сбросить'}
                </button>
              </div>
              {visibleSessions.length === 0 ? (
                <div className="hud-surface rounded-xl p-4 text-center font-mono text-xs hud-text-muted">
                  {lang === 'en' ? 'No workouts on this day.' : 'В этот день тренировок не было.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleSessions.map((s) => renderSessionCard(s))}
                </div>
              )}
            </div>
          ) : (
            <div className="font-mono text-[10px] text-center hud-text-muted">
              {lang === 'en'
                ? 'Tap a highlighted day to preview its workouts.'
                : 'Нажмите на день в календаре, чтобы посмотреть тренировки.'}
            </div>
          )}
        </div>
      ) : history.length === 0 ? (
        <div className="hud-surface rounded-2xl p-8 text-center space-y-2">
          <Dumbbell className="w-6 h-6 hud-text-muted mx-auto" />
          <div className="font-mono text-xs font-bold uppercase tracking-wider hud-text-secondary">
            {t(lang, 'historyEmptyTitle')}
          </div>
          <p className="text-xs hud-text-muted">{t(lang, 'historyEmptyDesc')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {history.map((session, idx) => renderSessionCard(session, history.length - idx))}
        </div>
      )}
    </div>
  );
}
