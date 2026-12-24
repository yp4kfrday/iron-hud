import { Language, MuscleGroup } from '../types/workout';

const DICT = {
  ru: {
    navSession: 'Сессия',
    navWorkout: 'Тренировка',
    navHistory: 'История',
    navSettings: 'Настройки',

    lvlPrefix: 'УР.',
    tonnageLabel: 'ТОННАЖ',
    kgUnit: 'КГ',
    kgLower: 'кг',
    setsShort: 'подх.',
    exShort: 'упр.',
    xpToLvl: 'XP ДО УР.',
    thisWeek: 'Эта неделя',
    workoutDay: 'Тренировка',
    restDay: 'Отдых',
    focusBadge: 'ФОКУС',
    protocolsTitle: 'ПРОТОКОЛЫ',
    readyToStart: 'Готов к старту',
    newLabel: 'Новый',
    today: 'Сегодня',
    yesterday: 'Вчера',
    daysAgo: 'дн. назад',
    emptyWorkout: 'ПУСТАЯ ТРЕНИРОВКА',
    emptyHistoryHint: 'История пуста • загрузить 3 демо-сессии?',
    demoBtn: 'ДЕМО',

    finishBtn: '[ ■ ФИНИШ ]',
    resetBtn: 'СБРОС',
    resetSessionTitle: 'Отменить и сбросить всю тренировку',
    resetConfirmText: 'Сбросить всю тренировку?',
    yesReset: 'ДА',
    noKeep: 'НЕТ',
    activeStatusLabel: 'АКТИВНА',
    setsHeader: 'ПОДХ:',
    restLabel: 'ОТДЫХ',
    secShort: 'С',
    secFull: 'СЕК',
    lastPrefix: 'ПРОШЛЫЙ:',
    lastFirstRecord: 'ПРОШЛЫЙ: ПЕРВАЯ ЗАПИСЬ',
    bwShort: 'Б/В',
    activeSetLabel: 'ПОДХОД',
    weightKgLabel: 'ВЕС (КГ)',
    repsLabel: 'ПОВТОРЫ',
    completeBtn: 'ВЫПОЛНИТЬ',
    addSetBtn: 'ДОБАВИТЬ ПОДХОД',
    addExerciseBtn: 'ДОБАВИТЬ УПРАЖНЕНИЕ',
    newExerciseTitle: 'НОВОЕ УПРАЖНЕНИЕ',
    exercisePlaceholder: 'Название упражнения...',
    addBtn: 'ДОБАВИТЬ',
    quickPick: 'БЫСТРЫЙ ВЫБОР',

    historySubtitle: 'АРХИВ СЕССИЙ',
    historyTitle: 'История тренировок',
    historyEmptyTitle: 'ИСТОРИЯ ПУСТА',
    historyEmptyDesc: 'Завершите первую тренировку — она появится здесь с тоннажем, XP и отчётом.',
    aiBadge: 'ИИ',
    analysisBadge: 'АНАЛИЗ',

    reportSubtitle: 'ОТЧЁТ СЕССИИ',
    statTime: 'ВРЕМЯ',
    statTonnage: 'ТОННАЖ',
    statSets: 'ПОДХ.',
    statXp: 'ОПЫТ',
    analysisTitle: 'АНАЛИЗ ПРОГРЕССИИ',
    localTag: 'ЛОКАЛЬНЫЙ',
    analyzingBtn: 'АНАЛИЗ...',
    refreshAnalysisBtn: 'ОБНОВИТЬ АНАЛИЗ',
    runAnalysisBtn: 'АНАЛИЗ ТРЕНИРОВКИ',
    localBtn: 'ЛОКАЛЬНО',
    aiVerdictLabel: 'ВЕРДИКТ ИИ',
    localVerdictLabel: 'ЛОКАЛЬНЫЙ ВЕРДИКТ',
    highlightsLabel: 'НАБЛЮДЕНИЯ',
    plateauLabel: 'ПЛАТО',
    nextSessionLabel: 'НА СЛЕДУЮЩУЮ СЕССИЮ',
    completedExercisesLabel: 'ВЫПОЛНЕННЫЕ УПРАЖНЕНИЯ',
    exportTitle: 'ЭКСПОРТ ОТЧЁТА',
    hideMd: 'Скрыть MD',
    showMd: 'Показать MD',
    copiedBtn: 'СКОПИРОВАНО',
    copyBtn: 'СКОПИРОВАТЬ',
    obsidianBtn: 'В OBSIDIAN',
    downloadMd: 'СКАЧАТЬ .MD',
    downloadTxt: 'СКАЧАТЬ .TXT',

    settingsSubtitle: 'КОНФИГУРАЦИЯ',
    settingsTitle: 'Настройки',
    secAppearance: '01 // ТЕМА И ЯЗЫК',
    themeLabel: 'Оформление',
    themeDark: 'ТЁМНАЯ',
    themeLight: 'СВЕТЛАЯ',
    langLabel: 'Язык интерфейса',
    secTimer: '02 // ТАЙМЕР И ОТКЛИК',
    defaultRestLabel: 'Отдых по умолчанию',
    soundLabel: 'Звук (Web Audio API)',
    soundDesc: 'Щелчок подхода и сигнал конца отдыха',
    hapticsLabel: 'Виброотклик',
    hapticsDesc: 'Короткая вибрация при отметке подхода',
    secAiMemory: '03 // ПАМЯТЬ ИИ (ЯВНАЯ)',
    secAi: '04 // ИИ-ПРОВАЙДЕР (АНАЛИЗ)',
    modelLabel: 'Модель',
    apiKeyLabel: 'API-ключ',
    testConnBtn: 'ПРОВЕРИТЬ СОЕДИНЕНИЕ',
    testingConnBtn: 'ПРОВЕРКА...',
    secObsidian: '05 // ЭКСПОРТ В OBSIDIAN',
    vaultLabel: 'Хранилище (опц.)',
    folderLabel: 'Папка',
    secData: '06 // ДАННЫЕ (LOCALSTORAGE)',
    exportJsonBtn: 'ЭКСПОРТ JSON',
    importJsonBtn: 'ИМПОРТ JSON',
    clearHistoryBtn: 'ОЧИСТИТЬ ИСТОРИЮ',
    clearConfirmText: 'Удалить все записи?',
    cancelBtn: 'ОТМЕНА',
    deleteBtn: 'УДАЛИТЬ',
    backupSaved: 'Резервная копия JSON сохранена.',
    backupImported: 'Импортировано тренировок:',
    backupReadError: 'Ошибка чтения файла.',
  },
  en: {
    navSession: 'Session',
    navWorkout: 'Workout',
    navHistory: 'History',
    navSettings: 'Settings',

    lvlPrefix: 'LVL.',
    tonnageLabel: 'TONNAGE',
    kgUnit: 'KG',
    kgLower: 'kg',
    setsShort: 'sets',
    exShort: 'ex.',
    xpToLvl: 'XP TO LVL.',
    thisWeek: 'This week',
    workoutDay: 'Workout',
    restDay: 'Rest',
    focusBadge: 'FOCUS',
    protocolsTitle: 'PROTOCOLS',
    readyToStart: 'Ready to start',
    newLabel: 'New',
    today: 'Today',
    yesterday: 'Yesterday',
    daysAgo: 'd ago',
    emptyWorkout: 'EMPTY WORKOUT',
    emptyHistoryHint: 'No sessions yet • load 3 demo workouts?',
    demoBtn: 'DEMO',

    finishBtn: '[ ■ FINISH ]',
    resetBtn: 'RESET',
    resetSessionTitle: 'Cancel and discard entire workout',
    resetConfirmText: 'Discard entire workout?',
    yesReset: 'YES',
    noKeep: 'NO',
    activeStatusLabel: 'ACTIVE',
    setsHeader: 'SETS:',
    restLabel: 'REST',
    secShort: 'S',
    secFull: 'SEC',
    lastPrefix: 'LAST:',
    lastFirstRecord: 'LAST: FIRST LOG',
    bwShort: 'BW',
    activeSetLabel: 'SET',
    weightKgLabel: 'WEIGHT (KG)',
    repsLabel: 'REPS',
    completeBtn: 'COMPLETE',
    addSetBtn: 'ADD SET',
    addExerciseBtn: 'ADD EXERCISE',
    newExerciseTitle: 'NEW EXERCISE',
    exercisePlaceholder: 'Exercise name...',
    addBtn: 'ADD',
    quickPick: 'QUICK PICK',

    historySubtitle: 'SESSION ARCHIVE',
    historyTitle: 'Workout History',
    historyEmptyTitle: 'NO HISTORY YET',
    historyEmptyDesc: 'Finish your first workout to track tonnage, XP, and reports here.',
    aiBadge: 'AI',
    analysisBadge: 'REVIEW',

    reportSubtitle: 'SESSION REPORT',
    statTime: 'TIME',
    statTonnage: 'TONNAGE',
    statSets: 'SETS',
    statXp: 'XP',
    analysisTitle: 'PROGRESSION REVIEW',
    localTag: 'LOCAL',
    analyzingBtn: 'ANALYZING...',
    refreshAnalysisBtn: 'REFRESH REVIEW',
    runAnalysisBtn: 'ANALYZE WORKOUT',
    localBtn: 'LOCAL',
    aiVerdictLabel: 'AI VERDICT',
    localVerdictLabel: 'LOCAL VERDICT',
    highlightsLabel: 'NOTES',
    plateauLabel: 'PLATEAU',
    nextSessionLabel: 'NEXT SESSION',
    completedExercisesLabel: 'COMPLETED EXERCISES',
    exportTitle: 'EXPORT REPORT',
    hideMd: 'Hide MD',
    showMd: 'Show MD',
    copiedBtn: 'COPIED',
    copyBtn: 'COPY',
    obsidianBtn: 'OBSIDIAN',
    downloadMd: 'SAVE .MD',
    downloadTxt: 'SAVE .TXT',

    settingsSubtitle: 'CONFIGURATION',
    settingsTitle: 'Settings',
    secAppearance: '01 // THEME & LANGUAGE',
    themeLabel: 'Appearance',
    themeDark: 'DARK',
    themeLight: 'LIGHT',
    langLabel: 'Interface language',
    secTimer: '02 // TIMER & FEEDBACK',
    defaultRestLabel: 'Default rest',
    soundLabel: 'Sound (Web Audio API)',
    soundDesc: 'Set click and rest timer chime',
    hapticsLabel: 'Haptics',
    hapticsDesc: 'Short vibration on set completion',
    secAiMemory: '03 // AI MEMORY (EXPLICIT)',
    secAi: '04 // AI PROVIDER (ANALYSIS)',
    modelLabel: 'Model',
    apiKeyLabel: 'API key',
    testConnBtn: 'TEST CONNECTION',
    testingConnBtn: 'TESTING...',
    secObsidian: '05 // OBSIDIAN EXPORT',
    vaultLabel: 'Vault (opt.)',
    folderLabel: 'Folder',
    secData: '06 // DATA (LOCALSTORAGE)',
    exportJsonBtn: 'EXPORT JSON',
    importJsonBtn: 'IMPORT JSON',
    clearHistoryBtn: 'CLEAR HISTORY',
    clearConfirmText: 'Delete all sessions?',
    cancelBtn: 'CANCEL',
    deleteBtn: 'DELETE',
    backupSaved: 'JSON backup downloaded.',
    backupImported: 'Imported workouts:',
    backupReadError: 'Failed to read backup file.',
  },
} as const;

export type I18nKey = keyof (typeof DICT)['ru'];

export function t(lang: Language, key: I18nKey): string {
  return DICT[lang][key];
}

export function getDayLabels(lang: Language): string[] {
  return lang === 'en'
    ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
    : ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
}

export function getPresetShortTitle(presetId: string, fallback: string, lang: Language): string {
  const map: Record<string, { ru: string; en: string }> = {
    push: { ru: 'Жим', en: 'Push' },
    pull: { ru: 'Тяга', en: 'Pull' },
    legs: { ru: 'Ноги', en: 'Legs' },
    bodyweight: { ru: 'Свой вес', en: 'Bodyweight' },
  };
  return map[presetId]?.[lang] || fallback;
}

export function getRankLabel(rankRu: string, lang: Language): string {
  if (lang === 'ru') return rankRu;
  const map: Record<string, string> = {
    Новобранец: 'Rookie',
    Адепт: 'Adept',
    Воитель: 'Fighter',
    Ветеран: 'Veteran',
    Гладиатор: 'Gladiator',
    Титан: 'Titan',
    Легенда: 'Legend',
  };
  return map[rankRu] || rankRu;
}

export function getMuscleGroupLabel(group: MuscleGroup, lang: Language): string {
  if (lang === 'ru') return group;
  const map: Record<MuscleGroup, string> = {
    грудь: 'chest',
    спина: 'back',
    ноги: 'legs',
    плечи: 'shoulders',
    руки: 'arms',
    кор: 'core',
    'всё тело': 'full body',
  };
  return map[group] || group;
}

export function formatRelativeDays(iso: string | null, lang: Language): string {
  if (!iso) return t(lang, 'newLabel');
  const then = new Date(iso);
  const now = new Date();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.max(0, Math.round((startNow - startThen) / 86400000));
  if (diffDays === 0) return t(lang, 'today');
  if (diffDays === 1) return t(lang, 'yesterday');
  return `${diffDays} ${t(lang, 'daysAgo')}`;
}
