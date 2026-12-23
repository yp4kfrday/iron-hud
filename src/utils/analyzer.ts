import { MuscleGroup, WorkoutAnalysis, WorkoutSession } from '../types/workout';

function getCompletedSets(session: WorkoutSession) {
  return session.exercises.flatMap((ex) =>
    ex.sets
      .filter((s) => s.completed)
      .map((s) => ({
        exerciseName: ex.name,
        muscleGroup: ex.muscleGroup,
        weight: s.weight,
        reps: s.reps,
      }))
  );
}

function maxLoadForExercise(
  session: WorkoutSession,
  exerciseName: string
): { weight: number; reps: number } | null {
  const ex = session.exercises.find(
    (e) => e.name.trim().toLowerCase() === exerciseName.trim().toLowerCase()
  );
  if (!ex) return null;
  const done = ex.sets.filter((s) => s.completed);
  if (done.length === 0) return null;
  return done.reduce(
    (best, s) =>
      s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)
        ? { weight: s.weight, reps: s.reps }
        : best,
    { weight: 0, reps: 0 }
  );
}

export function runLocalAnalysis(
  current: WorkoutSession,
  history: WorkoutSession[]
): WorkoutAnalysis {
  const recentHistory = history.filter((s) => s.id !== current.id).slice(0, 5);

  const comparable = recentHistory.filter(
    (s) =>
      (current.presetId && s.presetId === current.presetId) ||
      s.title.toLowerCase() === current.title.toLowerCase()
  );
  const baselineSessions =
    comparable.length > 0 ? comparable.slice(0, 3) : recentHistory.slice(0, 3);

  let tonnageDeltaPct: number | null = null;
  if (baselineSessions.length > 0 && current.totalTonnage > 0) {
    const avgBaseline =
      baselineSessions.reduce((acc, s) => acc + s.totalTonnage, 0) / baselineSessions.length;
    if (avgBaseline > 0) {
      tonnageDeltaPct = Math.round(((current.totalTonnage - avgBaseline) / avgBaseline) * 100);
    }
  }

  const allSets = getCompletedSets(current);
  const totalSets = allSets.length;
  const avgReps =
    totalSets > 0
      ? Math.round((allSets.reduce((sum, s) => sum + s.reps, 0) / totalSets) * 10) / 10
      : 0;

  let repComment = 'смешанные повторы';
  if (avgReps > 0 && avgReps <= 5.5) repComment = 'тяжёлая работа на силу';
  else if (avgReps > 5.5 && avgReps <= 12.5) repComment = 'хороший диапазон на массу';
  else if (avgReps > 12.5) repComment = 'многоповторка на выносливость';

  let volumeComment = 'нормальный объём';
  if (totalSets < 8) volumeComment = 'короткая или лёгкая тренировка';
  else if (totalSets > 22) volumeComment = 'много подходов, не перегори';

  const muscleCounts = new Map<MuscleGroup, number>();
  for (const s of allSets) {
    muscleCounts.set(s.muscleGroup, (muscleCounts.get(s.muscleGroup) || 0) + 1);
  }
  const topMuscles = [...muscleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m, c]) => `${m} (${c})`)
    .join(', ');

  const highlights: string[] = [];
  const plateaus: string[] = [];
  const tips: string[] = [];

  if (tonnageDeltaPct !== null) {
    if (tonnageDeltaPct > 12) {
      highlights.push(`В этот раз ты поднял заметно больше, чем обычно (+${tonnageDeltaPct}% по весу).`);
    } else if (tonnageDeltaPct > 3) {
      highlights.push(`Поднял чуть больше обычного (+${tonnageDeltaPct}% по сумме веса).`);
    } else if (tonnageDeltaPct < -8) {
      highlights.push(
        `По общему весу вышло на ${Math.abs(tonnageDeltaPct)}% меньше обычного — если это не разгрузка, обрати внимание на сон и отдых.`
      );
    } else {
      highlights.push(
        `По общему весу примерно как обычно (${tonnageDeltaPct >= 0 ? '+' : ''}${tonnageDeltaPct}%).`
      );
    }
  } else {
    highlights.push('Первая запись в истории — со следующей тренировки уже будет видно, куда идут веса.');
  }

  highlights.push(`В среднем ${avgReps} повт. за подход — ${repComment}.`);
  if (topMuscles) {
    highlights.push(`Больше всего досталось: ${topMuscles}.`);
  }

  // Check per-exercise progress and stalls
  for (const ex of current.exercises) {
    const curMax = maxLoadForExercise(current, ex.name);
    if (!curMax) continue;

    const prevRecords = recentHistory
      .map((s) => maxLoadForExercise(s, ex.name))
      .filter((r): r is { weight: number; reps: number } => r !== null);

    if (prevRecords.length >= 1) {
      const last = prevRecords[0];
      if (curMax.weight > last.weight || (curMax.weight === last.weight && curMax.reps > last.reps)) {
        highlights.push(
          `В «${ex.name}» пошёл плюс: ${curMax.weight > 0 ? `${curMax.weight} кг × ` : ''}${curMax.reps}.`
        );
      }
    }

    if (prevRecords.length >= 2) {
      const stalled = prevRecords
        .slice(0, 2)
        .every((r) => r.weight === curMax.weight && r.reps === curMax.reps);
      if (stalled) {
        plateaus.push(
          `«${ex.name}» стоит на месте уже 3 тренировки подряд (${curMax.weight > 0 ? `${curMax.weight} кг × ` : ''}${curMax.reps}).`
        );
      }
    }
  }

  if (plateaus.length > 0) {
    const stalledName = plateaus[0].match(/«([^»]+)»/)?.[1] || 'этом упражнении';
    tips.push(
      `В «${stalledName}» попробуй накинуть +2.5 кг в первом подходе или отдохнуть на полминуты дольше.`
    );
  } else if (tonnageDeltaPct !== null && tonnageDeltaPct > 10) {
    tips.push('Неплохо прибавил — в следующий раз просто повтори эти же веса чисто по технике.');
  } else if (avgReps >= 12) {
    tips.push('Повторы уже дошли до 12+ — в следующий раз смело накидывай 2.5–5 кг.');
  } else {
    tips.push('В следующий раз попробуй дожать ещё +1 повтор в последнем подходе базовых упражнений.');
  }

  if (totalSets > 22) {
    tips.push('Подходов больше 22 — если к концу силы проседают, убери пару лишних подходов в изоляции.');
  } else if (totalSets < 8) {
    tips.push('Если не планировал лёгкий день, можно докинуть ещё 1–2 упражнения до 10–14 подходов.');
  } else {
    tips.push('Держи паузу 1.5–2 минуты в тяжёлых подходах, чтобы не терять силу к концу.');
  }

  let verdict = 'Ровная, спокойная тренировка без провалов.';
  if (tonnageDeltaPct !== null && tonnageDeltaPct > 3 && plateaus.length === 0) {
    verdict = 'Норм поработал, веса идут вверх.';
  } else if (plateaus.length > 0) {
    verdict = 'Часть упражнений застряла на одних цифрах — пора чуть поменять вес или повторы.';
  } else if (tonnageDeltaPct !== null && tonnageDeltaPct < -8) {
    verdict = 'Сегодня вышло полегче обычного — как разгрузка ок, но проверь восстановление.';
  }

  return {
    mode: 'local',
    generatedAt: new Date().toISOString(),
    verdict,
    tonnageDeltaPct,
    volumeSummary: `${totalSets} подходов • ${volumeComment}`,
    highlights: highlights.slice(0, 4),
    tips: tips.slice(0, 2),
    plateaus,
  };
}
