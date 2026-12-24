import { describe, expect, it } from 'vitest';
import { ExerciseLog, WorkoutSession } from '../types/workout';
import { calcPlayerProfile, calcSessionMetrics, calcSetXp, formatDuration } from './xp';

function makeSession(xpEarned: number): WorkoutSession {
  return {
    id: `s-${xpEarned}`,
    title: 'Test',
    startedAt: '2026-01-01T10:00:00.000Z',
    finishedAt: '2026-01-01T10:45:00.000Z',
    durationSec: 2700,
    exercises: [],
    totalTonnage: 0,
    totalSets: 0,
    xpEarned,
  };
}

describe('xp utilities', () => {
  describe('calcSetXp', () => {
    it('calculates base + weight bonus for weighted sets and caps bonus at 45', () => {
      expect(calcSetXp(60, 8)).toBe(25 + Math.round(480 * 0.025)); // 37
      expect(calcSetXp(200, 15)).toBe(70); // 25 + 45 cap
    });

    it('calculates bodyweight rep bonus and caps bonus at 35', () => {
      expect(calcSetXp(0, 10)).toBe(25 + Math.round(10 * 1.8)); // 43
      expect(calcSetXp(0, 30)).toBe(60); // 25 + 35 cap
    });

    it('clamps negative inputs to zero', () => {
      expect(calcSetXp(-50, -5)).toBe(25);
    });
  });

  describe('calcSessionMetrics', () => {
    it('counts only completed sets for tonnage, totalSets, and xpEarned', () => {
      const exercises: ExerciseLog[] = [
        {
          id: 'ex-1',
          name: 'Жим лёжа',
          muscleGroup: 'грудь',
          sets: [
            { id: '1', weight: 60, reps: 8, completed: true },
            { id: '2', weight: 60, reps: 8, completed: true },
            { id: '3', weight: 65, reps: 6, completed: false },
          ],
        },
        {
          id: 'ex-2',
          name: 'Подтягивания',
          muscleGroup: 'спина',
          sets: [{ id: '4', weight: 0, reps: 10, completed: true }],
        },
      ];

      const metrics = calcSessionMetrics(exercises);
      expect(metrics.plannedSets).toBe(4);
      expect(metrics.totalSets).toBe(3);
      expect(metrics.totalTonnage).toBe(960);
      expect(metrics.xpEarned).toBe(calcSetXp(60, 8) * 2 + calcSetXp(0, 10));
    });
  });

  describe('calcPlayerProfile', () => {
    it('starts at level 1 Новобранец with 0 XP', () => {
      const profile = calcPlayerProfile([]);
      expect(profile).toEqual({
        totalXp: 0,
        level: 1,
        rank: 'Новобранец',
        currentLevelXp: 0,
        nextLevelXp: 200,
        progressPct: 0,
      });
    });

    it('progresses levels and ranks at exact thresholds', () => {
      // level = floor(sqrt(totalXp / 200)) + 1
      // level 4 requires (4-1)^2 * 200 = 1800 XP -> rank index floor(3/3)=1 -> Адепт
      const adept = calcPlayerProfile([makeSession(1800)]);
      expect(adept.level).toBe(4);
      expect(adept.rank).toBe('Адепт');
      expect(adept.progressPct).toBe(0);

      // level 7 requires 36 * 200 = 7200 XP -> Воитель
      const fighter = calcPlayerProfile([makeSession(7000)], 200);
      expect(fighter.level).toBe(7);
      expect(fighter.rank).toBe('Воитель');

      // very high XP caps at Легенда
      const legend = calcPlayerProfile([makeSession(200000)]);
      expect(legend.rank).toBe('Легенда');
      expect(legend.progressPct).toBeGreaterThanOrEqual(0);
      expect(legend.progressPct).toBeLessThanOrEqual(100);
    });
  });

  describe('formatDuration', () => {
    it('formats under an hour as MM:SS and >= 1h as Hч MMм', () => {
      expect(formatDuration(0)).toBe('00:00');
      expect(formatDuration(95)).toBe('01:35');
      expect(formatDuration(3660)).toBe('1ч 01м');
    });
  });
});
