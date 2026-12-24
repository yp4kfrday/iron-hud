import { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Minus, Plus, RotateCcw, Timer, Trash2, X } from 'lucide-react';
import { MUSCLE_GROUPS, QUICK_EXERCISES } from '../data/presets';
import { AppSettings, ExerciseLog, MuscleGroup, WorkoutSession } from '../types/workout';
import { getMuscleGroupLabel, t } from '../utils/i18n';
import { findPreviousExercise } from '../utils/storage';
import { calcSessionMetrics, calcSetXp, formatDuration } from '../utils/xp';
import { RestTimerBar } from './RestTimerBar';
import { SegmentedBar } from './SegmentedBar';

interface ActiveWorkoutViewProps {
  session: WorkoutSession;
  history: WorkoutSession[];
  settings: AppSettings;
  restRemainingSec: number | null;
  restTotalSec: number;
  xpToast: { id: number; delta: number } | null;
  onUpdateSession: (next: WorkoutSession) => void;
  onToggleSet: (exerciseId: string, setId: string) => void;
  onStartRest: (seconds?: number) => void;
  onAdjustRest: (deltaSec: number) => void;
  onSkipRest: () => void;
  onFinish: () => void;
  onCancel: () => void;
  onSaveAsTemplate: (session: WorkoutSession) => void;
}

export function ActiveWorkoutView({
  session,
  history,
  settings,
  restRemainingSec,
  restTotalSec,
  xpToast,
  onUpdateSession,
  onToggleSet,
  onStartRest,
  onAdjustRest,
  onSkipRest,
  onFinish,
  onCancel,
  onSaveAsTemplate,
}: ActiveWorkoutViewProps) {
  const lang = settings.language;
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';

  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000))
  );
  const [focusedSetId, setFocusedSetId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newExName, setNewExName] = useState('');
  const [newExGroup, setNewExGroup] = useState<MuscleGroup>('грудь');
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    const startMs = new Date(session.startedAt).getTime();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.startedAt]);

  const metrics = calcSessionMetrics(session.exercises);
  const progressPct =
    metrics.plannedSets > 0
      ? Math.min(100, Math.round((metrics.totalSets / metrics.plannedSets) * 100))
      : 0;

  // Determine the single active set: focused uncompleted set, else first uncompleted set across workout
  const activeSetId = useMemo(() => {
    if (focusedSetId) {
      const stillUncompleted = session.exercises.some((ex) =>
        ex.sets.some((s) => s.id === focusedSetId && !s.completed)
      );
      if (stillUncompleted) return focusedSetId;
    }
    for (const ex of session.exercises) {
      const next = ex.sets.find((s) => !s.completed);
      if (next) return next.id;
    }
    return null;
  }, [session.exercises, focusedSetId]);

  const updateSetNumeric = (
    exerciseId: string,
    setId: string,
    field: 'weight' | 'reps',
    value: number
  ) => {
    const clamped = Math.max(0, Math.round(value * 10) / 10);
    const nextExercises = session.exercises.map((ex) => {
      if (ex.id !== exerciseId) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s) => (s.id === setId ? { ...s, [field]: clamped } : s)),
      };
    });
    const m = calcSessionMetrics(nextExercises);
    onUpdateSession({
      ...session,
      exercises: nextExercises,
      totalTonnage: m.totalTonnage,
      totalSets: m.totalSets,
      xpEarned: m.xpEarned,
    });
  };

  const updateSetField = (
    exerciseId: string,
    setId: string,
    field: 'weight' | 'reps',
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? 0 : Math.max(0, Number(rawValue.replace(',', '.')) || 0);
    updateSetNumeric(exerciseId, setId, field, parsed);
  };

  const stepWeight = (exerciseId: string, setId: string, current: number, dir: 1 | -1) => {
    const step = current < 20 && dir === -1 ? 1 : current < 20 && current % 2.5 !== 0 ? 1 : 2.5;
    updateSetNumeric(exerciseId, setId, 'weight', current + dir * step);
  };

  const stepReps = (exerciseId: string, setId: string, current: number, dir: 1 | -1) => {
    updateSetNumeric(exerciseId, setId, 'reps', current + dir);
  };

  const addSet = (exerciseId: string) => {
    const newId = crypto.randomUUID();
    const nextExercises = session.exercises.map((ex) => {
      if (ex.id !== exerciseId) return ex;
      const last = ex.sets[ex.sets.length - 1];
      return {
        ...ex,
        sets: [
          ...ex.sets,
          {
            id: newId,
            weight: last ? last.weight : 0,
            reps: last ? last.reps : 10,
            completed: false,
          },
        ],
      };
    });
    onUpdateSession({ ...session, exercises: nextExercises });
    setFocusedSetId(newId);
  };

  const removeSet = (exerciseId: string, setId: string) => {
    const nextExercises = session.exercises.map((ex) => {
      if (ex.id !== exerciseId) return ex;
      return {
        ...ex,
        sets: ex.sets.filter((s) => s.id !== setId),
      };
    });
    const m = calcSessionMetrics(nextExercises);
    onUpdateSession({
      ...session,
      exercises: nextExercises,
      totalTonnage: m.totalTonnage,
      totalSets: m.totalSets,
      xpEarned: m.xpEarned,
    });
  };

  const removeExercise = (exerciseId: string) => {
    const nextExercises = session.exercises.filter((ex) => ex.id !== exerciseId);
    const m = calcSessionMetrics(nextExercises);
    onUpdateSession({
      ...session,
      exercises: nextExercises,
      totalTonnage: m.totalTonnage,
      totalSets: m.totalSets,
      xpEarned: m.xpEarned,
    });
  };

  const addExercise = (name: string, muscleGroup: MuscleGroup) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const prev = findPreviousExercise(trimmed, history);
    const defaultWeight = prev ? prev.bestWeight : 0;
    const defaultReps = prev ? prev.bestRepsAtMax : 10;

    const firstSetId = crypto.randomUUID();
    const newExercise: ExerciseLog = {
      id: crypto.randomUUID(),
      name: trimmed,
      muscleGroup,
      sets: [
        { id: firstSetId, weight: defaultWeight, reps: defaultReps, completed: false },
        { id: crypto.randomUUID(), weight: defaultWeight, reps: defaultReps, completed: false },
        { id: crypto.randomUUID(), weight: defaultWeight, reps: defaultReps, completed: false },
      ],
    };

    onUpdateSession({
      ...session,
      exercises: [...session.exercises, newExercise],
    });
    setFocusedSetId(firstSetId);
    setNewExName('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-3.5 pb-24 md:pb-10">
      {/* Sticky Tactical Header */}
      <div className="sticky sticky-safe-top z-30 -mx-3.5 md:-mx-6 px-3.5 md:px-6 pt-2 pb-2.5 hud-header border-b space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 font-mono">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest hud-emerald shrink-0">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse glow-emerald-soft"
                style={{ backgroundColor: 'var(--accent-emerald)' }}
              />
              {t(lang, 'activeStatusLabel')}
            </span>
            <span className="text-sm font-bold hud-text tabular-nums">
              {formatDuration(elapsedSec)}
            </span>
            <span className="text-xs font-bold hud-emerald tabular-nums">
              +{metrics.xpEarned} XP
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmCancel((v) => !v)}
              className="btn-secondary h-9 px-2.5 rounded-xl font-mono text-[10px] font-bold uppercase flex items-center gap-1"
              title={t(lang, 'resetSessionTitle')}
              aria-label={t(lang, 'resetSessionTitle')}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t(lang, 'resetBtn')}</span>
            </button>

            <button
              type="button"
              onClick={onFinish}
              disabled={metrics.totalSets === 0}
              className="btn-primary h-9 px-3 rounded-xl font-mono font-bold text-[11px] uppercase tracking-wider shrink-0"
            >
              {t(lang, 'finishBtn')}
            </button>
          </div>
        </div>

        {/* Two-step inline cancel confirmation */}
        {confirmCancel && (
          <div className="hud-surface-elevated rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] hud-text-secondary">
              {t(lang, 'resetConfirmText')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="btn-secondary h-7 px-2.5 rounded-lg font-mono text-[10px] font-bold"
              >
                {t(lang, 'noKeep')}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="btn-primary h-7 px-2.5 rounded-lg font-mono text-[10px] font-bold"
              >
                {t(lang, 'yesReset')}
              </button>
            </div>
          </div>
        )}

        {/* Segmented Set-Completion Bar */}
        <div className="relative">
          <SegmentedBar percent={progressPct} segments={24} heightClass="h-2" tone="emerald" />
          {xpToast && (
            <div
              key={xpToast.id}
              className="animate-xp-pop pointer-events-none absolute -top-5 right-0 px-1.5 py-0.5 rounded-md hud-badge-emerald font-mono text-[10px] font-bold tabular-nums"
            >
              +{xpToast.delta} XP
            </div>
          )}
        </div>

        {/* Metrics & Rest Badge Row */}
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <div className="flex items-center gap-3 hud-text-muted">
            <span>
              <strong className="hud-text">{metrics.totalTonnage.toLocaleString(locale)}</strong>{' '}
              {t(lang, 'kgUnit')}
            </span>
            <span>
              {t(lang, 'setsHeader')}{' '}
              <strong className="hud-text">
                {metrics.totalSets}/{metrics.plannedSets}
              </strong>
            </span>
          </div>

          {restRemainingSec !== null ? (
            <span className="px-2 py-0.5 rounded-lg hud-pill-active text-[10px] font-bold uppercase tracking-wider">
              {t(lang, 'restLabel')} {formatDuration(restRemainingSec)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onStartRest(settings.defaultRestSec)}
              className="btn-secondary px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
            >
              <Timer className="w-3 h-3" />
              {t(lang, 'restLabel')} {settings.defaultRestSec}
              {t(lang, 'secShort')}
            </button>
          )}
        </div>

        {restRemainingSec !== null && (
          <RestTimerBar
            remainingSec={restRemainingSec}
            totalSec={restTotalSec}
            lang={lang}
            onAdjust={onAdjustRest}
            onSkip={onSkipRest}
          />
        )}
      </div>

      {/* Exercise Modules */}
      <div className="space-y-3">
        {session.exercises.map((ex, exIdx) => {
          const prev = findPreviousExercise(ex.name, history);
          const hasActiveSet = ex.sets.some((s) => s.id === activeSetId);
          const num = String(exIdx + 1).padStart(2, '0');

          return (
            <section
              key={ex.id}
              className={`rounded-2xl transition-colors ${
                hasActiveSet ? 'hud-surface-elevated' : 'hud-surface'
              } p-3 space-y-2.5`}
            >
              {/* Module Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider hud-text leading-snug">
                    <span className="hud-text-muted mr-1.5">{num}.</span>
                    {ex.name}
                  </h2>
                  <div className="font-mono text-[10px] hud-text-muted uppercase tracking-wider tabular-nums mt-0.5">
                    {prev
                      ? `${t(lang, 'lastPrefix')} ${prev.bestWeight > 0 ? `${prev.bestWeight} ${t(lang, 'kgUnit')} × ` : `${t(lang, 'bwShort')} × `}${prev.bestRepsAtMax}`
                      : t(lang, 'lastFirstRecord')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => removeExercise(ex.id)}
                  className="w-7 h-7 hud-text-muted hover:hud-text flex items-center justify-center shrink-0"
                  aria-label="Remove exercise"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Sets List */}
              <div className="space-y-1.5">
                {ex.sets.map((s, idx) => {
                  const setNum = String(idx + 1).padStart(2, '0');
                  const isActive = s.id === activeSetId && !s.completed;

                  // 1. Completed Set -> Compact Dimmed Row
                  if (s.completed) {
                    const setXp = calcSetXp(s.weight, s.reps);
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hud-subtle opacity-70 hover:opacity-100 transition-opacity font-mono tabular-nums"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onToggleSet(ex.id, s.id);
                            setFocusedSetId(s.id);
                          }}
                          className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                        >
                          <span className="text-xs font-bold hud-emerald">[✓]</span>
                          <span className="text-[11px] hud-text-muted">{setNum}</span>
                          <span className="text-xs font-bold hud-text-secondary">
                            {s.weight > 0
                              ? `${s.weight} ${t(lang, 'kgUnit')} × ${s.reps}`
                              : `${t(lang, 'bwShort')} × ${s.reps}`}
                          </span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-bold hud-emerald">+{setXp} XP</span>
                          <button
                            type="button"
                            onClick={() => removeSet(ex.id, s.id)}
                            className="hud-text-muted hover:hud-text p-0.5"
                            aria-label="Remove set"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // 2. Active Set -> Clean Subtle Highlight + Large Steppers + Primary Action
                  if (isActive) {
                    return (
                      <div
                        key={s.id}
                        className="hud-subtle border-[var(--border-strong)] rounded-xl p-2.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between font-mono">
                          <span className="text-[10px] font-bold uppercase tracking-widest hud-text-secondary">
                            {t(lang, 'activeSetLabel')} {setNum}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeSet(ex.id, s.id)}
                            className="hud-text-muted hover:hud-text p-1"
                            aria-label="Remove set"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {/* Weight Stepper */}
                          <div className="space-y-1">
                            <div className="font-mono text-[10px] uppercase tracking-wider hud-text-muted text-center">
                              {t(lang, 'weightKgLabel')}
                            </div>
                            <div className="flex items-center rounded-lg overflow-hidden hud-input">
                              <button
                                type="button"
                                onClick={() => stepWeight(ex.id, s.id, s.weight, -1)}
                                className="w-10 h-11 flex items-center justify-center hud-text-secondary hover:bg-[var(--bg-hover)] active:opacity-70 shrink-0"
                                aria-label="Decrease weight"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.5"
                                min="0"
                                value={s.weight === 0 ? '' : s.weight}
                                placeholder="0"
                                onChange={(e) =>
                                  updateSetField(ex.id, s.id, 'weight', e.target.value)
                                }
                                className="w-full h-11 bg-transparent text-center font-mono text-base font-bold hud-text tabular-nums focus:outline-none"
                                aria-label="Weight"
                              />
                              <button
                                type="button"
                                onClick={() => stepWeight(ex.id, s.id, s.weight, 1)}
                                className="w-10 h-11 flex items-center justify-center hud-text-secondary hover:bg-[var(--bg-hover)] active:opacity-70 shrink-0"
                                aria-label="Increase weight"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Reps Stepper */}
                          <div className="space-y-1">
                            <div className="font-mono text-[10px] uppercase tracking-wider hud-text-muted text-center">
                              {t(lang, 'repsLabel')}
                            </div>
                            <div className="flex items-center rounded-lg overflow-hidden hud-input">
                              <button
                                type="button"
                                onClick={() => stepReps(ex.id, s.id, s.reps, -1)}
                                className="w-10 h-11 flex items-center justify-center hud-text-secondary hover:bg-[var(--bg-hover)] active:opacity-70 shrink-0"
                                aria-label="Decrease reps"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                value={s.reps === 0 ? '' : s.reps}
                                placeholder="0"
                                onChange={(e) =>
                                  updateSetField(ex.id, s.id, 'reps', e.target.value)
                                }
                                className="w-full h-11 bg-transparent text-center font-mono text-base font-bold hud-text tabular-nums focus:outline-none"
                                aria-label="Reps"
                              />
                              <button
                                type="button"
                                onClick={() => stepReps(ex.id, s.id, s.reps, 1)}
                                className="w-10 h-11 flex items-center justify-center hud-text-secondary hover:bg-[var(--bg-hover)] active:opacity-70 shrink-0"
                                aria-label="Increase reps"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleSet(ex.id, s.id)}
                          className="btn-primary w-full h-11 rounded-xl font-mono text-xs font-bold uppercase tracking-[0.12em] flex items-center justify-center"
                        >
                          <span>{t(lang, 'completeBtn')}</span>
                        </button>
                      </div>
                    );
                  }

                  // 3. Upcoming Set -> Compact Row (tap to focus)
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hud-subtle hover:border-[var(--border-hover)] transition-colors font-mono tabular-nums"
                    >
                      <button
                        type="button"
                        onClick={() => setFocusedSetId(s.id)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        <span className="text-[11px] hud-text-muted">[ ]</span>
                        <span className="text-[11px] hud-text-muted">{setNum}</span>
                        <span className="text-xs hud-text-secondary">
                          {s.weight > 0
                            ? `${s.weight} ${t(lang, 'kgUnit')} × ${s.reps}`
                            : `${t(lang, 'bwShort')} × ${s.reps}`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSet(ex.id, s.id)}
                        className="hud-text-muted hover:hud-text p-0.5"
                        aria-label="Remove set"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => addSet(ex.id)}
                className="btn-dashed w-full h-9 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3 h-3" />
                {t(lang, 'addSetBtn')}
              </button>
            </section>
          );
        })}
      </div>

      {/* Add Exercise & Quiet Save-as-Template Link */}
      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="btn-dashed w-full h-11 rounded-xl font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
        >
          <Plus className="w-3.5 h-3.5" />
          {t(lang, 'addExerciseBtn')}
        </button>

        {session.exercises.length > 0 && (
          <div className="flex justify-center pt-0.5">
            <button
              type="button"
              onClick={() => onSaveAsTemplate(session)}
              className="font-mono text-[10px] uppercase tracking-wider hud-text-muted hover:hud-text hover:underline underline-offset-4 inline-flex items-center gap-1.5 py-1 transition-colors"
            >
              <BookmarkPlus className="w-3 h-3" />
              {lang === 'en' ? 'Save as template' : 'Сохранить как шаблон'}
            </button>
          </div>
        )}
      </div>

      {/* Add Exercise Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 hud-backdrop backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="hud-surface-elevated rounded-2xl w-full max-w-lg p-4 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs font-bold uppercase tracking-widest hud-text">
                {t(lang, 'newExerciseTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={newExName}
                onChange={(e) => setNewExName(e.target.value)}
                placeholder={t(lang, 'exercisePlaceholder')}
                className="hud-input w-full h-11 rounded-xl px-3 text-sm"
              />

              <div className="flex flex-wrap gap-1.5">
                {MUSCLE_GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setNewExGroup(g)}
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-[10px] uppercase font-bold ${
                      newExGroup === g ? 'hud-pill-active' : 'hud-pill'
                    }`}
                  >
                    {getMuscleGroupLabel(g, lang)}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!newExName.trim()}
                onClick={() => addExercise(newExName, newExGroup)}
                className="btn-primary w-full h-11 rounded-xl font-mono font-bold text-xs uppercase tracking-wider"
              >
                {t(lang, 'addBtn')}
              </button>
            </div>

            <div className="pt-3 border-t hud-border">
              <div className="font-mono text-[10px] uppercase tracking-widest hud-text-muted mb-2">
                {t(lang, 'quickPick')}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {QUICK_EXERCISES.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => addExercise(item.name, item.muscleGroup)}
                    className="btn-secondary h-10 px-3 rounded-lg flex items-center justify-between text-left"
                  >
                    <span className="text-xs font-medium hud-text">{item.name}</span>
                    <span className="font-mono text-[10px] uppercase hud-text-muted">
                      {getMuscleGroupLabel(item.muscleGroup, lang)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
