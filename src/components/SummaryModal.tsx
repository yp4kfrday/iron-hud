import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { AppSettings, UserMemoryItem, WorkoutAnalysis, WorkoutSession } from '../types/workout';
import { runLocalAnalysis } from '../utils/analyzer';
import {
  buildMarkdownReport,
  buildObsidianUri,
  copyToClipboard,
  downloadTextFile,
  formatIsoDate,
  formatRussianDate,
} from '../utils/export';
import { getMuscleGroupLabel, t } from '../utils/i18n';
import { formatShortModelName, isAiConfigured, runAIAnalysis } from '../utils/llm';
import { formatDuration } from '../utils/xp';

interface SummaryModalProps {
  session: WorkoutSession;
  history: WorkoutSession[];
  settings: AppSettings;
  memoryItems: UserMemoryItem[];
  useServerProxy: boolean;
  onUpdateAnalysis: (sessionId: string, analysis: WorkoutAnalysis) => void;
  onSaveAsTemplate: (session: WorkoutSession) => void;
  onClose: () => void;
}

export function SummaryModal({
  session,
  history,
  settings,
  memoryItems,
  useServerProxy,
  onUpdateAnalysis,
  onSaveAsTemplate,
  onClose,
}: SummaryModalProps) {
  const lang = settings.language;
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';

  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showMarkdown, setShowMarkdown] = useState(false);

  const aiReady = isAiConfigured(settings) || (useServerProxy && settings.aiProvider === 'cloud');

  const handleAnalyze = async (forceLocal = false) => {
    setAnalyzing(true);
    setAiError(null);
    try {
      if (!forceLocal && aiReady) {
        const result = await runAIAnalysis(session, history, settings, {
          memoryItems,
          useServerProxy,
        });
        onUpdateAnalysis(session.id, result);
      } else {
        const result = runLocalAnalysis(session, history);
        onUpdateAnalysis(session.id, result);
      }
    } catch (err) {
      const fallbackMsg = lang === 'en' ? 'LLM connection error' : 'Ошибка подключения к LLM';
      const msg = err instanceof Error ? err.message : fallbackMsg;
      setAiError(
        lang === 'en'
          ? `${msg}. Local analysis was used instead.`
          : `${msg}. Выполнен локальный анализ.`
      );
      const fallback = runLocalAnalysis(session, history);
      onUpdateAnalysis(session.id, fallback);
    } finally {
      setAnalyzing(false);
    }
  };

  const markdown = buildMarkdownReport(session);
  const dateSlug = formatIsoDate(session.finishedAt || session.startedAt);
  const fileBase = `${dateSlug}-${session.title.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '-')}`;

  const handleCopy = async () => {
    const ok = await copyToClipboard(markdown);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = (ext: 'md' | 'txt') => {
    downloadTextFile(
      markdown,
      `${fileBase}.${ext}`,
      ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    );
  };

  const handleObsidian = () => {
    const uri = buildObsidianUri(session, settings);
    window.location.href = uri;
  };

  const analysis = session.analysis;

  return (
    <div className="fixed inset-0 z-50 hud-backdrop backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4">
      <div className="hud-surface-elevated rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-2.5 border-b hud-border">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted tabular-nums">
              {t(lang, 'reportSubtitle')} // {formatRussianDate(session.finishedAt || session.startedAt)}
            </div>
            <h2 className="text-base font-bold hud-text mt-0.5">{session.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Key Stats Grid */}
        <div className="grid grid-cols-4 gap-1.5 font-mono tabular-nums">
          <div className="rounded-xl hud-subtle p-2 text-center">
            <div className="text-[9px] hud-text-muted uppercase">{t(lang, 'statTime')}</div>
            <div className="text-xs font-bold hud-text mt-0.5">
              {formatDuration(session.durationSec)}
            </div>
          </div>
          <div className="rounded-xl hud-subtle p-2 text-center">
            <div className="text-[9px] hud-text-muted uppercase">{t(lang, 'statTonnage')}</div>
            <div className="text-xs font-bold hud-text mt-0.5">
              {session.totalTonnage.toLocaleString(locale)}
            </div>
          </div>
          <div className="rounded-xl hud-subtle p-2 text-center">
            <div className="text-[9px] hud-text-muted uppercase">{t(lang, 'statSets')}</div>
            <div className="text-xs font-bold hud-text mt-0.5">{session.totalSets}</div>
          </div>
          <div className="rounded-xl hud-badge-emerald p-2 text-center">
            <div className="text-[9px] uppercase font-bold opacity-85">{t(lang, 'statXp')}</div>
            <div className="text-xs font-bold mt-0.5">+{session.xpEarned}</div>
          </div>
        </div>

        {/* Analysis Block */}
        <section className="rounded-2xl hud-subtle p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider hud-text">
              {t(lang, 'analysisTitle')}
            </h3>
            <span
              title={aiReady ? settings.aiModel || 'LLM' : t(lang, 'localTag')}
              className="font-mono text-[10px] px-2 py-0.5 rounded-md hud-surface hud-text-secondary max-w-[175px] truncate"
            >
              {aiReady ? `AI // ${formatShortModelName(settings.aiModel)}` : t(lang, 'localTag')}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={analyzing}
              onClick={() => handleAnalyze(false)}
              className="btn-primary flex-1 h-10 rounded-xl font-mono font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t(lang, 'analyzingBtn')}
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {analysis ? t(lang, 'refreshAnalysisBtn') : t(lang, 'runAnalysisBtn')}
                </>
              )}
            </button>

            {aiReady && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => handleAnalyze(true)}
                className="btn-secondary h-10 px-3 rounded-xl font-mono text-[10px] font-bold uppercase"
              >
                {t(lang, 'localBtn')}
              </button>
            )}
          </div>

          {(aiError || analysis?.statusNote) && (
            <div className="rounded-xl hud-warn-box p-2.5 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 hud-warn-title shrink-0 mt-0.5" />
              <span>{aiError || analysis?.statusNote}</span>
            </div>
          )}

          {analysis && (
            <div className="space-y-2.5 pt-1">
              <div className="hud-brackets hud-surface rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    title={analysis.mode === 'ai' ? analysis.modelName : t(lang, 'localVerdictLabel')}
                    className="font-mono text-[10px] uppercase tracking-wider hud-text-muted"
                  >
                    {analysis.mode === 'ai'
                      ? t(lang, 'aiVerdictLabel')
                      : t(lang, 'localVerdictLabel')}
                  </span>
                  {analysis.tonnageDeltaPct !== null && (
                    <span
                      className={`font-mono text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        analysis.tonnageDeltaPct > 0
                          ? 'hud-badge-emerald'
                          : analysis.tonnageDeltaPct < 0
                            ? 'hud-badge-rose'
                            : 'hud-subtle hud-text-secondary'
                      }`}
                    >
                      {analysis.tonnageDeltaPct >= 0 ? '+' : ''}
                      {analysis.tonnageDeltaPct}% {t(lang, 'statTonnage')}
                    </span>
                  )}
                </div>
                <p className="text-sm hud-text font-medium leading-snug">{analysis.verdict}</p>
                <p className="font-mono text-[11px] hud-text-muted">{analysis.volumeSummary}</p>
              </div>

              {analysis.highlights.length > 0 && (
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider hud-text-muted">
                    {t(lang, 'highlightsLabel')}
                  </div>
                  <ul className="space-y-1 text-xs hud-text-secondary list-disc pl-4">
                    {analysis.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.plateaus.length > 0 && (
                <div className="rounded-xl hud-warn-box p-2.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider hud-warn-title font-bold">
                    {t(lang, 'plateauLabel')}
                  </div>
                  <ul className="space-y-1 text-xs list-disc pl-4">
                    {analysis.plateaus.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.tips.length > 0 && (
                <div className="rounded-xl hud-surface p-2.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider hud-text font-bold">
                    {t(lang, 'nextSessionLabel')}
                  </div>
                  <ul className="space-y-1 text-xs hud-text-secondary list-disc pl-4">
                    {analysis.tips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Exercises Breakdown */}
        <section className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-widest hud-text-muted">
            {t(lang, 'completedExercisesLabel')}
          </div>
          <div className="space-y-1">
            {session.exercises.map((ex, idx) => {
              const done = ex.sets.filter((s) => s.completed);
              if (done.length === 0) return null;
              return (
                <div
                  key={ex.id}
                  className="rounded-xl hud-subtle px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold hud-text truncate">
                      <span className="font-mono hud-text-muted mr-1.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {ex.name}
                    </div>
                    <div className="font-mono text-[11px] hud-text-muted tabular-nums mt-0.5">
                      {done
                        .map((s) =>
                          s.weight > 0 ? `${s.weight}×${s.reps}` : `${t(lang, 'bwShort')}×${s.reps}`
                        )
                        .join(' · ')}
                    </div>
                  </div>
                  <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded-md hud-surface hud-text-muted shrink-0">
                    {getMuscleGroupLabel(ex.muscleGroup, lang)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Export Controls */}
        <section className="space-y-2.5 pt-2.5 border-t hud-border">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-widest hud-text-muted">
              {t(lang, 'exportTitle')}
            </span>
            <button
              type="button"
              onClick={() => setShowMarkdown((v) => !v)}
              className="font-mono text-[10px] uppercase hud-text-secondary hover:hud-text underline underline-offset-4"
            >
              {showMarkdown ? t(lang, 'hideMd') : t(lang, 'showMd')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 hud-emerald" />
                  {t(lang, 'copiedBtn')}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  {t(lang, 'copyBtn')}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleObsidian}
              className="btn-primary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t(lang, 'obsidianBtn')}
            </button>

            <button
              type="button"
              onClick={() => handleDownload('md')}
              className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {t(lang, 'downloadMd')}
            </button>

            <button
              type="button"
              onClick={() => handleDownload('txt')}
              className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              {t(lang, 'downloadTxt')}
            </button>
          </div>

          {session.exercises.length > 0 && (
            <button
              type="button"
              onClick={() => onSaveAsTemplate(session)}
              className="btn-secondary w-full h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              {lang === 'en' ? 'SAVE AS TEMPLATE' : 'СОХРАНИТЬ КАК ШАБЛОН'}
            </button>
          )}

          {showMarkdown && (
            <pre className="rounded-xl hud-subtle p-3 text-[11px] hud-text-secondary overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed">
              {markdown}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
