import {
  AppSettings,
  CustomWorkoutTemplate,
  ExerciseLog,
  PreviousExerciseRef,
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
  aiProvider: 'ollama',
  aiBaseUrl: 'http://localhost:11434/v1',
  aiApiKey: '',
  aiModel: 'qwen3.5:4b',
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

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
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
