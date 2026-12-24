export type MuscleGroup =
  | 'грудь'
  | 'спина'
  | 'ноги'
  | 'плечи'
  | 'руки'
  | 'кор'
  | 'всё тело';

export interface SetEntry {
  id: string;
  weight: number;
  reps: number;
  completed: boolean;
  completedAt?: string;
}

export interface ExerciseLog {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  sets: SetEntry[];
}

export type AnalysisMode = 'ai' | 'local';

export interface WorkoutAnalysis {
  mode: AnalysisMode;
  modelName?: string;
  statusNote?: string;
  generatedAt: string;
  verdict: string;
  tonnageDeltaPct: number | null;
  volumeSummary: string;
  highlights: string[];
  tips: string[];
  plateaus: string[];
}

export interface WorkoutSession {
  id: string;
  title: string;
  presetId?: string;
  startedAt: string;
  finishedAt?: string;
  durationSec: number;
  exercises: ExerciseLog[];
  totalTonnage: number;
  totalSets: number;
  xpEarned: number;
  analysis?: WorkoutAnalysis;
}

export interface WorkoutPresetExercise {
  name: string;
  muscleGroup: MuscleGroup;
  defaultSets: number;
  defaultWeight: number;
  defaultReps: number;
}

export interface WorkoutPreset {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  exercises: WorkoutPresetExercise[];
}

export interface CustomTemplateExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  defaultSets: number;
  defaultWeight: number;
  defaultReps: number;
}

export interface CustomWorkoutTemplate {
  id: string;
  name: string;
  exercises: CustomTemplateExercise[];
  createdAt: string;
  updatedAt: string;
}

export type AIProviderPreset = 'ollama' | 'lmstudio' | 'cloud';
export type ThemeMode = 'dark' | 'light';
export type Language = 'ru' | 'en';

export interface AppSettings {
  theme: ThemeMode;
  language: Language;
  defaultRestSec: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  aiProvider: AIProviderPreset;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  obsidianVault: string;
  obsidianFolder: string;
}

export interface PreviousExerciseRef {
  date: string;
  sets: Array<{ weight: number; reps: number }>;
  bestWeight: number;
  bestRepsAtMax: number;
}

export interface AuthUser {
  id: string;
  email: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export type MemoryCategory = 'preference' | 'injury' | 'goal' | 'note';

export interface UserMemoryItem {
  id: string;
  userId: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
}
