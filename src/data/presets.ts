import { MuscleGroup, WorkoutPreset } from '../types/workout';

export const WORKOUT_PRESETS: WorkoutPreset[] = [
  {
    id: 'push',
    name: 'Жим (Push)',
    subtitle: 'Грудь, плечи, трицепс',
    tag: 'СИЛА / ВЕРХ',
    exercises: [
      { name: 'Жим штанги лёжа', muscleGroup: 'грудь', defaultSets: 4, defaultWeight: 60, defaultReps: 8 },
      { name: 'Жим гантелей на наклонной', muscleGroup: 'грудь', defaultSets: 3, defaultWeight: 22, defaultReps: 10 },
      { name: 'Армейский жим стоя', muscleGroup: 'плечи', defaultSets: 3, defaultWeight: 40, defaultReps: 8 },
      { name: 'Махи гантелями в стороны', muscleGroup: 'плечи', defaultSets: 3, defaultWeight: 10, defaultReps: 14 },
      { name: 'Разгибания на трицепс в блоке', muscleGroup: 'руки', defaultSets: 3, defaultWeight: 25, defaultReps: 12 },
    ],
  },
  {
    id: 'pull',
    name: 'Тяга (Pull)',
    subtitle: 'Спина, задняя дельта, бицепс',
    tag: 'СПИНА / ХВАТ',
    exercises: [
      { name: 'Подтягивания', muscleGroup: 'спина', defaultSets: 4, defaultWeight: 0, defaultReps: 8 },
      { name: 'Тяга штанги в наклоне', muscleGroup: 'спина', defaultSets: 4, defaultWeight: 60, defaultReps: 8 },
      { name: 'Тяга горизонтального блока', muscleGroup: 'спина', defaultSets: 3, defaultWeight: 50, defaultReps: 10 },
      { name: 'Тяга к лицу (Face Pull)', muscleGroup: 'плечи', defaultSets: 3, defaultWeight: 20, defaultReps: 15 },
      { name: 'Подъём штанги на бицепс', muscleGroup: 'руки', defaultSets: 3, defaultWeight: 30, defaultReps: 10 },
    ],
  },
  {
    id: 'legs',
    name: 'Ноги (Legs)',
    subtitle: 'Квадрицепсы, бицепс бедра, икры',
    tag: 'БАЗА / НИЗ',
    exercises: [
      { name: 'Приседания со штангой', muscleGroup: 'ноги', defaultSets: 4, defaultWeight: 80, defaultReps: 6 },
      { name: 'Румынская тяга', muscleGroup: 'ноги', defaultSets: 4, defaultWeight: 70, defaultReps: 8 },
      { name: 'Жим ногами в тренажёре', muscleGroup: 'ноги', defaultSets: 3, defaultWeight: 120, defaultReps: 12 },
      { name: 'Сгибание ног лёжа', muscleGroup: 'ноги', defaultSets: 3, defaultWeight: 40, defaultReps: 12 },
      { name: 'Подъём на носки стоя', muscleGroup: 'ноги', defaultSets: 3, defaultWeight: 50, defaultReps: 15 },
    ],
  },
  {
    id: 'bodyweight',
    name: 'Свой вес',
    subtitle: 'Воркаут без железа',
    tag: 'КАЛИСТЕНИКА',
    exercises: [
      { name: 'Отжимания от пола', muscleGroup: 'грудь', defaultSets: 4, defaultWeight: 0, defaultReps: 15 },
      { name: 'Подтягивания', muscleGroup: 'спина', defaultSets: 4, defaultWeight: 0, defaultReps: 8 },
      { name: 'Отжимания на брусьях', muscleGroup: 'грудь', defaultSets: 3, defaultWeight: 0, defaultReps: 10 },
      { name: 'Болгарские выпады', muscleGroup: 'ноги', defaultSets: 3, defaultWeight: 0, defaultReps: 12 },
      { name: 'Подъём ног в висе', muscleGroup: 'кор', defaultSets: 3, defaultWeight: 0, defaultReps: 12 },
    ],
  },
];

export const QUICK_EXERCISES: Array<{ name: string; muscleGroup: MuscleGroup }> = [
  { name: 'Жим штанги лёжа', muscleGroup: 'грудь' },
  { name: 'Приседания со штангой', muscleGroup: 'ноги' },
  { name: 'Становая тяга', muscleGroup: 'спина' },
  { name: 'Подтягивания', muscleGroup: 'спина' },
  { name: 'Отжимания на брусьях', muscleGroup: 'грудь' },
  { name: 'Армейский жим стоя', muscleGroup: 'плечи' },
  { name: 'Тяга верхнего блока', muscleGroup: 'спина' },
  { name: 'Выпады с гантелями', muscleGroup: 'ноги' },
  { name: 'Молотковые сгибания', muscleGroup: 'руки' },
  { name: 'Скручивания на пресс', muscleGroup: 'кор' },
];

export const TEMPLATE_EXERCISE_SUGGESTIONS: Array<{ name: string; muscleGroup: MuscleGroup }> = [
  // Грудь
  { name: 'Жим штанги лёжа', muscleGroup: 'грудь' },
  { name: 'Жим гантелей на наклонной', muscleGroup: 'грудь' },
  { name: 'Отжимания на брусьях', muscleGroup: 'грудь' },
  { name: 'Отжимания от пола', muscleGroup: 'грудь' },
  // Спина
  { name: 'Подтягивания', muscleGroup: 'спина' },
  { name: 'Становая тяга', muscleGroup: 'спина' },
  { name: 'Тяга штанги в наклоне', muscleGroup: 'спина' },
  { name: 'Тяга верхнего блока', muscleGroup: 'спина' },
  { name: 'Тяга горизонтального блока', muscleGroup: 'спина' },
  // Ноги
  { name: 'Приседания со штангой', muscleGroup: 'ноги' },
  { name: 'Румынская тяга', muscleGroup: 'ноги' },
  { name: 'Жим ногами в тренажёре', muscleGroup: 'ноги' },
  { name: 'Выпады с гантелями', muscleGroup: 'ноги' },
  { name: 'Болгарские выпады', muscleGroup: 'ноги' },
  { name: 'Сгибание ног лёжа', muscleGroup: 'ноги' },
  // Плечи
  { name: 'Армейский жим стоя', muscleGroup: 'плечи' },
  { name: 'Махи гантелями в стороны', muscleGroup: 'плечи' },
  { name: 'Тяга к лицу (Face Pull)', muscleGroup: 'плечи' },
  // Руки
  { name: 'Подъём штанги на бицепс', muscleGroup: 'руки' },
  { name: 'Молотковые сгибания', muscleGroup: 'руки' },
  { name: 'Разгибания на трицепс в блоке', muscleGroup: 'руки' },
  // Кор
  { name: 'Скручивания на пресс', muscleGroup: 'кор' },
  { name: 'Подъём ног в висе', muscleGroup: 'кор' },
  { name: 'Планка', muscleGroup: 'кор' },
  // Всё тело
  { name: 'Бёрпи', muscleGroup: 'всё тело' },
  { name: 'Трастеры', muscleGroup: 'всё тело' },
  { name: 'Махи гирей', muscleGroup: 'всё тело' },
];

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'грудь',
  'спина',
  'ноги',
  'плечи',
  'руки',
  'кор',
  'всё тело',
];
