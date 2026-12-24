import {
  AppSettings,
  CustomTemplateExercise,
  CustomWorkoutTemplate,
  ExerciseLog,
  MuscleGroup,
  PreviousExerciseRef,
  ThemeMode,
  UserMemoryItem,
  WorkoutSession,
} from '../types/workout';

const HISTORY_KEY = 'iron_hud_history_v1';
const ACTIVE_KEY = 'iron_hud_active_v1';
const SETTINGS_KEY = 'iron_hud_settings_v1';
const GUEST_MEMORY_KEY = 'iron_hud_guest_memory_v1';
const CUSTOM_TEMPLATES_KEY = 'iron_hud_custom_templates_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'ru',
  defaultRestSec: 90,
  soundEnabled: true,
  hapticsEnabled: true,
  aiProvider: 'cloud',
  aiBaseUrl: '',
  aiApiKey: '',
  aiModel: '',
  obsidianVault: '',
  obsidianFolder: 'Тренировки',
};

export function loadHistory(): WorkoutSession[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(sessions: WorkoutSession[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(sessions));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveWorkout(): WorkoutSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WorkoutSession;
  } catch {
    return null;
  }
}

export function saveActiveWorkout(session: WorkoutSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_KEY);
    } else {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export function getSystemTheme(): ThemeMode {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

export function getDefaultSettings(): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    theme: getSystemTheme(),
  };
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const theme: ThemeMode =
      parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : defaults.theme;
    return { ...defaults, ...parsed, theme };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadGuestMemory(): UserMemoryItem[] {
  try {
    const raw = localStorage.getItem(GUEST_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestMemory(items: UserMemoryItem[]): void {
  try {
    localStorage.setItem(GUEST_MEMORY_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function loadCustomTemplates(): CustomWorkoutTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplates(templates: CustomWorkoutTemplate[]): void {
  try {
    localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage errors
  }
}

const VALID_MUSCLE_GROUPS = new Set<MuscleGroup>([
  'грудь',
  'спина',
  'ноги',
  'плечи',
  'руки',
  'кор',
  'всё тело',
]);

export const SAMPLE_TEMPLATES_JSON = JSON.stringify(
  {
    templates: [
      {
        name: 'Верх А',
        exercises: [
          { name: 'Жим штанги лёжа', sets: 4, reps: 8, weight: 60 },
          { name: 'Подтягивания', sets: 3, reps: 10, weight: 0, note: 'Без раскачки' },
        ],
      },
    ],
  },
  null,
  2
);

export function exportTemplatesJson(templates: CustomWorkoutTemplate[]): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      templates,
    },
    null,
    2
  );
}

export function parseTemplatesJson(raw: string): CustomWorkoutTemplate[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Ошибка синтаксиса JSON: проверьте кавычки и запятые.');
  }

  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.templates)) {
      list = obj.templates;
    } else if (typeof obj.name === 'string' && Array.isArray(obj.exercises)) {
      list = [obj];
    }
  }

  if (!list) {
    throw new Error('Неверная структура: нужен объект с полем "templates" или массив шаблонов.');
  }

  const now = new Date().toISOString();
  const valid: CustomWorkoutTemplate[] = [];

  for (const item of list.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
    if (!name || !Array.isArray(obj.exercises)) continue;

    const exercises: CustomTemplateExercise[] = [];
    for (const exRaw of obj.exercises.slice(0, 30)) {
      if (!exRaw || typeof exRaw !== 'object') continue;
      const ex = exRaw as Record<string, unknown>;
      const exName = typeof ex.name === 'string' ? ex.name.trim().slice(0, 80) : '';
      if (!exName) continue;
      const group = VALID_MUSCLE_GROUPS.has(ex.muscleGroup as MuscleGroup)
        ? (ex.muscleGroup as MuscleGroup)
        : 'всё тело';
      const rawSets = ex.defaultSets ?? ex.sets;
      const rawWeight = ex.defaultWeight ?? ex.weight;
      const rawReps = ex.defaultReps ?? ex.reps;
      exercises.push({
        id: typeof ex.id === 'string' && ex.id.trim() ? ex.id.trim() : crypto.randomUUID(),
        name: exName,
        muscleGroup: group,
        defaultSets: Math.max(1, Math.min(20, Math.round(Number(rawSets) || 3))),
        defaultWeight: Math.max(0, Number(rawWeight) || 0),
        defaultReps: Math.max(1, Math.min(200, Math.round(Number(rawReps) || 10))),
      });
    }

    if (exercises.length === 0) continue;
    valid.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : crypto.randomUUID(),
      name,
      exercises,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
      updatedAt: now,
    });
  }

  if (valid.length === 0) {
    throw new Error(
      'Не найдено валидных шаблонов: у каждого нужны "name" и непустой массив "exercises" с полем "name".'
    );
  }

  return valid;
}

export function parseTemplateExercisesFromText(rawText: string): CustomTemplateExercise[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);

  const out: CustomTemplateExercise[] = [];

  for (const line of lines.slice(0, 30)) {
    // Extract optional weight like "60кг", "60 kg", "@ 60"
    let defaultWeight = 0;
    let working = line;
    const weightMatch = working.match(/(?:@\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:кг|kg))\b/i);
    if (weightMatch) {
      defaultWeight = Math.max(0, Number((weightMatch[1] || weightMatch[2]).replace(',', '.')) || 0);
      working = working.replace(weightMatch[0], ' ').trim();
    }

    // Extract sets x reps like "4x8", "4 х 10", "3×12"
    let defaultSets = 3;
    let defaultReps = 10;
    const srMatch = working.match(/(\d{1,2})\s*[xх×*]\s*(\d{1,3})/i);
    if (srMatch) {
      defaultSets = Math.max(1, Math.min(20, Number(srMatch[1]) || 3));
      defaultReps = Math.max(1, Math.min(200, Number(srMatch[2]) || 10));
      working = working.replace(srMatch[0], ' ').trim();
    }

    const name = working.replace(/[-–—:,;\s]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) continue;

    out.push({
      id: crypto.randomUUID(),
      name,
      muscleGroup: 'всё тело',
      defaultSets,
      defaultWeight,
      defaultReps,
    });
  }

  return out;
}

export function findPreviousExercise(
  exerciseName: string,
  history: WorkoutSession[]
): PreviousExerciseRef | null {
  const target = exerciseName.trim().toLowerCase();
  for (const session of history) {
    const found: ExerciseLog | undefined = session.exercises.find(
      (ex) => ex.name.trim().toLowerCase() === target
    );
    if (found) {
      const doneSets = found.sets.filter((s) => s.completed);
      if (doneSets.length > 0) {
        let bestWeight = 0;
        let bestRepsAtMax = 0;
        for (const s of doneSets) {
          if (s.weight > bestWeight || (s.weight === bestWeight && s.reps > bestRepsAtMax)) {
            bestWeight = s.weight;
            bestRepsAtMax = s.reps;
          }
        }
        return {
          date: session.finishedAt || session.startedAt,
          sets: doneSets.map((s) => ({ weight: s.weight, reps: s.reps })),
          bestWeight,
          bestRepsAtMax,
        };
      }
    }
  }
  return null;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  history: WorkoutSession[];
  settings: AppSettings;
}

export function createBackupJson(history: WorkoutSession[], settings: AppSettings): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    history,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(raw: string): { history: WorkoutSession[]; settings?: AppSettings } {
  const parsed = JSON.parse(raw) as Partial<BackupPayload>;
  if (!parsed || !Array.isArray(parsed.history)) {
    throw new Error('Неверный формат файла резервной копии.');
  }
  return {
    history: parsed.history,
    settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : undefined,
  };
}
