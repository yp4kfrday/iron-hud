import { ExerciseLog, WorkoutSession } from '../types/workout';

const RANKS = [
  'Новобранец',
  'Адепт',
  'Воитель',
  'Ветеран',
  'Гладиатор',
  'Титан',
  'Легенда',
];

export function calcSetXp(weight: number, reps: number): number {
  const setTonnage = Math.max(0, weight) * Math.max(0, reps);
  const weightBonus =
    setTonnage > 0
      ? Math.min(45, Math.round(setTonnage * 0.025))
      : Math.min(35, Math.round(Math.max(0, reps) * 1.8));
  return 25 + weightBonus;
}

export function calcSessionMetrics(exercises: ExerciseLog[]): {
  totalTonnage: number;
  totalSets: number;
  plannedSets: number;
  xpEarned: number;
} {
  let totalTonnage = 0;
  let totalSets = 0;
  let plannedSets = 0;
  let xpEarned = 0;

  for (const ex of exercises) {
    plannedSets += ex.sets.length;
    for (const s of ex.sets) {
      if (s.completed) {
        totalSets += 1;
        const setTonnage = Math.max(0, s.weight) * Math.max(0, s.reps);
        totalTonnage += setTonnage;
        xpEarned += calcSetXp(s.weight, s.reps);
      }
    }
  }

  return {
    totalTonnage: Math.round(totalTonnage),
    totalSets,
    plannedSets,
    xpEarned,
  };
}

export function calcPlayerProfile(history: WorkoutSession[], activeXp = 0): {
  totalXp: number;
  level: number;
  rank: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const historyXp = history.reduce((sum, s) => sum + (s.xpEarned || 0), 0);
  const totalXp = historyXp + activeXp;

  const level = Math.floor(Math.sqrt(totalXp / 200)) + 1;
  const xpForCurrent = (level - 1) * (level - 1) * 200;
  const xpForNext = level * level * 200;
  const span = Math.max(1, xpForNext - xpForCurrent);
  const progressPct = Math.min(100, Math.max(0, Math.round(((totalXp - xpForCurrent) / span) * 100)));

  const rankIndex = Math.min(RANKS.length - 1, Math.floor((level - 1) / 3));
  return {
    totalXp,
    level,
    rank: RANKS[rankIndex],
    currentLevelXp: totalXp - xpForCurrent,
    nextLevelXp: xpForNext - xpForCurrent,
    progressPct,
  };
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}ч ${String(remMins).padStart(2, '0')}м`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
