import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  LayoutGrid,
  Pencil,
  Plus,
  Upload,
} from 'lucide-react';
import { WORKOUT_PRESETS } from '../data/presets';
import {
  AuthUser,
  CustomWorkoutTemplate,
  Language,
  SyncStatus,
  WorkoutPreset,
  WorkoutSession,
} from '../types/workout';
import { runLocalAnalysis } from '../utils/analyzer';
import { downloadTextFile } from '../utils/export';
import {
  formatRelativeDays,
  getDayLabels,
  getPresetShortTitle,
  getRankLabel,
  t,
} from '../utils/i18n';
import { exportTemplatesJson } from '../utils/storage';
import { calcPlayerProfile } from '../utils/xp';
import { HudMascot } from './HudMascot';
import { SegmentedBar } from './SegmentedBar';
import { TemplateImportModal } from './TemplateImportModal';

interface StartViewProps {
  history: WorkoutSession[];
  customTemplates: CustomWorkoutTemplate[];
  lang: Language;
  backendAvailable: boolean;
  user: AuthUser | null;
  syncStatus: SyncStatus;
  onOpenSettings: () => void;
  onStartPreset: (preset: WorkoutPreset) => void;
  onStartCustomTemplate: (template: CustomWorkoutTemplate) => void;
  onCreateTemplate: () => void;
  onEditTemplate: (template: CustomWorkoutTemplate) => void;
  onImportTemplates: (templates: CustomWorkoutTemplate[]) => void;
  onStartCustom: () => void;
  onLoadDemoHistory: () => void;
}

const PRESET_CODES: Record<string, string> = {
  push: '01_PUSH',
  pull: '02_PULL',
  legs: '03_LEGS',
  bodyweight: '04_BODYWEIGHT',
};

function formatSessionsCount(count: number, lang: Language): string {
  if (lang === 'en') {
    return `${count} ${count === 1 ? 'SESSION' : 'SESSIONS'}`;
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} СЕССИЯ`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} СЕССИИ`;
  return `${count} СЕССИЙ`;
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function StartView({
  history,
  customTemplates,
  lang,
  backendAvailable,
  user,
  syncStatus,
  onOpenSettings,
  onStartPreset,
  onStartCustomTemplate,
  onCreateTemplate,
  onEditTemplate,
  onImportTemplates,
  onStartCustom,
  onLoadDemoHistory,
}: StartViewProps) {
  const [showStarterPresets, setShowStarterPresets] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const handleExportTemplates = () => {
    const json = exportTemplatesJson(customTemplates);
    const date = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `iron-hud-templates-${date}.json`, 'application/json;charset=utf-8');
  };

  const handleImported = (parsed: CustomWorkoutTemplate[]) => {
    onImportTemplates(parsed);
    setImportFeedback(
      lang === 'en'
        ? `Imported templates: ${parsed.length}.`
        : `Импортировано шаблонов: ${parsed.length}.`
    );
  };
  const profile = calcPlayerProfile(history);
  const totalTonnage = history.reduce((sum, s) => sum + s.totalTonnage, 0);
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';

  // 7-day activity strip (oldest -> today)
  const streakDays = useMemo(() => {
    const workoutDayKeys = new Set(
      history.map((s) => toLocalDayKey(new Date(s.finishedAt || s.startedAt)))
    );
    const today = new Date();
    const dayLabels = getDayLabels(lang);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - idx));
      const key = toLocalDayKey(d);
      return {
        key,
        label: dayLabels[d.getDay()],
        active: workoutDayKeys.has(key),
      };
    });
  }, [history, lang]);

  // Next Focus: top tip or verdict from latest analyzed session
  const nextFocusText = useMemo(() => {
    if (history.length === 0) return null;
    const latestWithAnalysis = history.find((s) => s.analysis);
    if (latestWithAnalysis?.analysis) {
      return latestWithAnalysis.analysis.tips[0] || latestWithAnalysis.analysis.verdict;
    }
    const local = runLocalAnalysis(history[0], history.slice(1));
    return local.tips[0] || local.verdict;
  }, [history]);

  const getLastPresetSession = (presetId: string): WorkoutSession | null => {
    return history.find((s) => s.presetId === presetId) ?? null;
  };

  const todayLabel = new Date()
    .toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(/\./g, '')
    .toUpperCase();

  const latestSessionIso = history[0] ? history[0].finishedAt || history[0].startedAt : null;
  const rankLine = `${lang === 'en' ? 'RANK' : 'РАНГ'}: ${getRankLabel(profile.rank, lang)}`;
  const desktopSummary = latestSessionIso
    ? `${formatSessionsCount(history.length, lang)} · ${lang === 'en' ? 'LAST' : 'ПОСЛЕДНЯЯ'} ${formatRelativeDays(latestSessionIso, lang).toUpperCase()}`
    : `${formatSessionsCount(0, lang)} · ${t(lang, 'readyToStart').toUpperCase()}`;

  return (
    <div className="space-y-3 md:space-y-4 pb-20 md:pb-10">
      {/* Desktop compact context row above HUD card */}
      <div className="hidden md:flex items-center justify-between gap-4 px-0.5 font-mono text-[10px] uppercase tracking-[0.18em] hud-text-muted tabular-nums">
        <span>{todayLabel}</span>
        <span>{desktopSummary}</span>
      </div>

      {/* Top Character HUD */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        {/* Mobile top row: Rank + vertically aligned sync pill */}
        <div className="flex items-center justify-between gap-2 md:hidden">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted truncate">
            {rankLine}
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className={`shrink-0 font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md leading-none ${
              user
                ? syncStatus === 'error'
                  ? 'hud-warn-box'
                  : 'hud-badge-emerald'
                : 'hud-subtle hud-text-muted'
            }`}
          >
            {user
              ? syncStatus === 'syncing'
                ? lang === 'en'
                  ? 'SYNC...'
                  : 'СИНК...'
                : syncStatus === 'error'
                  ? lang === 'en'
                    ? 'SYNC ERR'
                    : 'ОШИБКА'
                  : lang === 'en'
                    ? 'SYNCED'
                    : 'СИНК'
              : backendAvailable
                ? lang === 'en'
                  ? 'GUEST'
                  : 'ГОСТЬ'
                : lang === 'en'
                  ? 'LOCAL'
                  : 'ЛОКАЛЬНО'}
          </button>
        </div>

        {/* Main metrics row: single clean horizontal row on md+, compact balanced row on mobile */}
        <div className="flex items-center justify-between gap-3 md:gap-4">
          <div className="min-w-0">
            <div className="hidden md:block font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
              {rankLine}
            </div>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2 md:mt-0.5">
              <span className="font-mono text-2xl font-bold tracking-tight hud-text tabular-nums leading-none">
                {t(lang, 'lvlPrefix')}
                {String(profile.level).padStart(2, '0')}
              </span>
              <span className="font-mono text-xs font-semibold hud-emerald tabular-nums mt-1 sm:mt-0">
                {profile.totalXp.toLocaleString(locale)} XP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3.5 md:gap-5 shrink-0">
            <HudMascot level={profile.level} lang={lang} />
            <div
              className="h-9 w-px shrink-0"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            />
            <div className="text-right">
              <div className="font-mono text-[10px] uppercase tracking-wider hud-text-muted leading-none">
                {t(lang, 'tonnageLabel')}
              </div>
              <div className="font-mono text-sm font-bold hud-text tabular-nums mt-1 whitespace-nowrap">
                {totalTonnage.toLocaleString(locale)} {t(lang, 'kgUnit')}
              </div>
            </div>
          </div>
        </div>

        {/* Segmented XP Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] hud-text-muted tabular-nums">
            <span>
              {t(lang, 'xpToLvl')}
              {String(profile.level + 1).padStart(2, '0')}
            </span>
            <span className={profile.progressPct >= 90 ? 'hud-emerald font-semibold' : ''}>
              {profile.currentLevelXp}/{profile.nextLevelXp} [{profile.progressPct}%]
            </span>
          </div>
          <SegmentedBar percent={profile.progressPct} segments={24} heightClass="h-2" tone="emerald" />
        </div>

        {/* 7-Day Activity Streak Strip */}
        <div className="flex items-center justify-between pt-2 border-t hud-border">
          <span className="font-mono text-[10px] uppercase tracking-wider hud-text-muted">
            {t(lang, 'thisWeek')}
          </span>
          <div className="flex items-center gap-1.5">
            {streakDays.map((day) => (
              <div key={day.key} className="flex flex-col items-center gap-1">
                <span
                  style={{
                    backgroundColor: day.active ? 'var(--accent-emerald)' : 'transparent',
                    borderColor: day.active ? 'var(--accent-emerald)' : 'var(--border-hairline)',
                    boxShadow: day.active ? 'var(--accent-emerald-glow)' : undefined,
                  }}
                  className="w-3.5 h-3.5 rounded-sm border"
                  title={`${day.label}: ${day.active ? t(lang, 'workoutDay') : t(lang, 'restDay')}`}
                />
                <span className="font-mono text-[8px] uppercase hud-text-muted leading-none">
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Next Focus (Conditional) */}
      {nextFocusText && (
        <div className="hud-surface-elevated rounded-xl px-3 py-2 flex items-start md:items-center gap-2">
          <span className="hud-pill-active font-mono text-[10px] font-bold uppercase tracking-wider rounded-md px-1.5 py-0.5 shrink-0 mt-0.5 md:mt-0">
            {t(lang, 'focusBadge')}
          </span>
          <p className="font-mono text-[11px] hud-text-secondary leading-snug break-words">
            {nextFocusText}
          </p>
        </div>
      )}

      {/* Primary Custom Workout Start Action */}
      <button
        type="button"
        onClick={onStartCustom}
        className="btn-primary w-full h-12 rounded-xl font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
      >
        <Plus className="w-4 h-4" />
        {t(lang, 'emptyWorkout')}
      </button>

      {/* User's Saved Templates (shown only when non-empty) */}
      {customTemplates.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
              {lang === 'en' ? 'MY TEMPLATES' : 'МОИ ШАБЛОНЫ'}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="font-mono text-[10px] font-bold uppercase hud-text-muted hover:hud-text flex items-center gap-1"
                title={lang === 'en' ? 'Import templates JSON' : 'Импорт шаблонов JSON'}
              >
                <Upload className="w-3 h-3" />
                {lang === 'en' ? 'Import' : 'Импорт'}
              </button>
              <button
                type="button"
                onClick={handleExportTemplates}
                className="font-mono text-[10px] font-bold uppercase hud-text-muted hover:hud-text flex items-center gap-1"
                title={lang === 'en' ? 'Export templates JSON' : 'Экспорт шаблонов JSON'}
              >
                <Download className="w-3 h-3" />
                {lang === 'en' ? 'Export' : 'Экспорт'}
              </button>
              <button
                type="button"
                onClick={onCreateTemplate}
                className="font-mono text-[10px] font-bold uppercase hud-text-secondary hover:hud-text flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                {lang === 'en' ? 'Template' : 'Шаблон'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {customTemplates.map((tpl) => {
              const lastSession = getLastPresetSession(`custom:${tpl.id}`);
              const lastDate = formatRelativeDays(
                lastSession ? lastSession.finishedAt || lastSession.startedAt : null,
                lang
              );
              const telemetry = lastSession
                ? lastSession.totalTonnage > 0
                  ? `${lastSession.totalTonnage.toLocaleString(locale)} ${t(lang, 'kgLower')} · ${lastSession.totalSets} ${t(lang, 'setsShort')}`
                  : `${lastSession.totalSets} ${t(lang, 'setsShort')}`
                : t(lang, 'readyToStart');

              return (
                <div
                  key={tpl.id}
                  className="hud-surface rounded-xl hover:border-[var(--border-hover)] p-3 flex flex-col justify-between min-h-[108px] relative"
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px] hud-text-muted tabular-nums">
                    <span>
                      {tpl.exercises.length} {t(lang, 'exShort')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditTemplate(tpl)}
                      className="p-1 -m-1 hud-text-muted hover:hud-text"
                      aria-label={lang === 'en' ? 'Edit template' : 'Редактировать шаблон'}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartCustomTemplate(tpl)}
                    className="text-left group my-1.5 flex-1 flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-sm font-bold tracking-tight hud-text truncate">
                        {tpl.name}
                      </div>
                      <div className="font-mono text-[10px] hud-text-muted tabular-nums truncate mt-0.5">
                        {telemetry}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 mt-1.5 border-t hud-border">
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          lastSession ? 'hud-text-muted' : 'hud-emerald'
                        }`}
                      >
                        {lastDate}
                      </span>
                      <span className="font-mono text-xs hud-text-muted group-hover:translate-x-0.5 transition-transform duration-150">
                        →
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {importFeedback && (
        <div className="hud-surface-elevated rounded-xl px-3 py-2 font-mono text-[11px] hud-text-secondary">
          {importFeedback}
        </div>
      )}

      {/* Optional Starter Templates & Demo Prompt */}
      <div className="hud-surface rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
        <span className="font-mono text-[10px] hud-text-muted">
          {history.length === 0
            ? t(lang, 'emptyHistoryHint')
            : lang === 'en'
              ? 'Optional starter templates'
              : 'Базовые шаблоны (опционально)'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {customTemplates.length === 0 && (
            <>
              <button
                type="button"
                onClick={onCreateTemplate}
                className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                {lang === 'en' ? 'TEMPLATE' : 'ШАБЛОН'}
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1"
              >
                <Upload className="w-3 h-3" />
                {lang === 'en' ? 'IMPORT' : 'ИМПОРТ'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowStarterPresets((v) => !v)}
            className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1"
          >
            <LayoutGrid className="w-3 h-3" />
            {lang === 'en' ? 'TEMPLATES' : 'ШАБЛОНЫ'}
            {showStarterPresets ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {history.length === 0 && (
            <button
              type="button"
              onClick={onLoadDemoHistory}
              className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1.5"
            >
              <Database className="w-3 h-3" />
              {t(lang, 'demoBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Optional Starter Protocols (hidden by default) */}
      {showStarterPresets && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
              {t(lang, 'protocolsTitle')}
            </h2>
            <span className="font-mono text-[10px] hud-text-muted tabular-nums">01—04</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {WORKOUT_PRESETS.map((preset) => {
              const code = PRESET_CODES[preset.id] || preset.id.toUpperCase();
              const shortTitle = getPresetShortTitle(preset.id, preset.name, lang);
              const lastSession = getLastPresetSession(preset.id);
              const lastDate = formatRelativeDays(
                lastSession ? lastSession.finishedAt || lastSession.startedAt : null,
                lang
              );
              const telemetry = lastSession
                ? lastSession.totalTonnage > 0
                  ? `${lastSession.totalTonnage.toLocaleString(locale)} ${t(lang, 'kgLower')} · ${lastSession.totalSets} ${t(lang, 'setsShort')}`
                  : `${lastSession.totalSets} ${t(lang, 'setsShort')}`
                : t(lang, 'readyToStart');

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onStartPreset(preset)}
                  className="hud-surface rounded-xl hover:border-[var(--border-hover)] active:scale-[0.98] group p-3 text-left flex flex-col justify-between min-h-[112px] transition-transform duration-120"
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px] tracking-wider hud-text-muted tabular-nums">
                    <span>{code}</span>
                    <span>
                      {preset.exercises.length} {t(lang, 'exShort')}
                    </span>
                  </div>

                  <div className="my-1.5">
                    <div className="text-base font-bold tracking-tight hud-text">{shortTitle}</div>
                    <div className="font-mono text-[10px] hud-text-muted tabular-nums truncate mt-0.5">
                      {telemetry}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t hud-border">
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        lastSession ? 'hud-text-muted' : 'hud-emerald'
                      }`}
                    >
                      {lastDate}
                    </span>
                    <span className="font-mono text-xs hud-text-muted group-hover:translate-x-0.5 transition-transform duration-150">
                      →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {showImportModal && (
        <TemplateImportModal
          lang={lang}
          onImport={handleImported}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </div>
  );
}
