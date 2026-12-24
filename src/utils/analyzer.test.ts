import { describe, expect, it } from 'vitest';
import { MuscleGroup, WorkoutSession } from '../types/workout';
import { runLocalAnalysis } from './analyzer';

function buildSession(opts: {
  id: string;
  title?: string;
  presetId?: string;
  exerciseName?: string;
  muscleGroup?: MuscleGroup;
  weight: number;
  reps: number;
  setsCount: number;
}): WorkoutSession {
  const sets = Array.from({ length: opts.setsCount }, (_, i) => ({
    id: `${opts.id}-set-${i}`,
    weight: opts.weight,
    reps: opts.reps,
    completed: true,
  }));
  const totalTonnage = opts.weight * opts.reps * opts.setsCount;
  return {
    id: opts.id,
    presetId: opts.presetId,
    title: opts.title || 'Жим (Push)',
    startedAt: '2026-01-10T10:00:00.000Z',
    finishedAt: '2026-01-10T10:45:00.000Z',
    durationSec: 2700,
    exercises: [
      {
        id: `${opts.id}-ex-1`,
        name: opts.exerciseName || 'Жим штанги лёжа',
        muscleGroup: opts.muscleGroup || 'грудь',
        sets,
      },
    ],
    totalTonnage,
    totalSets: opts.setsCount,
    xpEarned: opts.setsCount * 35,
  };
}

describe('runLocalAnalysis', () => {
  it('handles empty history gracefully with null tonnageDeltaPct', () => {
    const current = buildSession({ id: 'cur', weight: 60, reps: 8, setsCount: 10 });
    const res = runLocalAnalysis(current, []);

    expect(res.mode).toBe('local');
    expect(res.tonnageDeltaPct).toBeNull();
    expect(res.plateaus).toEqual([]);
    expect(res.highlights[0]).toContain('Первая запись');
    expect(res.tips.length).toBeGreaterThanOrEqual(1);
    expect(res.tips.length).toBeLessThanOrEqual(2);
  });

  it('computes positive tonnage delta and per-exercise progress highlight', () => {
    const prev1 = buildSession({ id: 'p1', presetId: 'push', weight: 60, reps: 8, setsCount: 10 }); // 4800
    const prev2 = buildSession({ id: 'p2', presetId: 'push', weight: 60, reps: 8, setsCount: 10 }); // 4800
    const current = buildSession({ id: 'cur', presetId: 'push', weight: 70, reps: 8, setsCount: 10 }); // 5600 (+17%)

    const res = runLocalAnalysis(current, [prev1, prev2]);

    expect(res.tonnageDeltaPct).toBe(17);
    expect(res.plateaus).toEqual([]);
    expect(res.verdict).toContain('веса идут вверх');
    expect(res.highlights.some((h) => h.includes('+17%'))).toBe(true);
    expect(res.highlights.some((h) => h.includes('Жим штанги лёжа') && h.includes('70 кг'))).toBe(true);
  });

  it('detects plateau when top weight and reps stay identical across 3 sessions', () => {
    const prev1 = buildSession({ id: 'p1', presetId: 'push', weight: 80, reps: 6, setsCount: 10 });
    const prev2 = buildSession({ id: 'p2', presetId: 'push', weight: 80, reps: 6, setsCount: 10 });
    const current = buildSession({ id: 'cur', presetId: 'push', weight: 80, reps: 6, setsCount: 10 });

    const res = runLocalAnalysis(current, [prev1, prev2]);

    expect(res.tonnageDeltaPct).toBe(0);
    expect(res.plateaus.length).toBe(1);
    expect(res.plateaus[0]).toContain('Жим штанги лёжа');
    expect(res.verdict).toContain('застряла');
    expect(res.tips[0]).toContain('+2.5 кг');
  });

  it('flags light/deload session when tonnage drops by more than 8%', () => {
    const prev = buildSession({ id: 'p1', presetId: 'push', weight: 80, reps: 8, setsCount: 10 }); // 6400
    const current = buildSession({ id: 'cur', presetId: 'push', weight: 60, reps: 8, setsCount: 6 }); // 2880 (-55%)

    const res = runLocalAnalysis(current, [prev]);

    expect(res.tonnageDeltaPct).toBe(-55);
    expect(res.verdict).toContain('полегче обычного');
    expect(res.volumeSummary).toContain('короткая или лёгкая');
  });
});
