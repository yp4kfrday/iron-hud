import { useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Upload, X } from 'lucide-react';
import { CustomWorkoutTemplate, Language } from '../types/workout';
import { copyToClipboard, downloadTextFile } from '../utils/export';
import { parseTemplatesJson, SAMPLE_TEMPLATES_JSON } from '../utils/storage';

interface TemplateImportModalProps {
  lang: Language;
  onImport: (templates: CustomWorkoutTemplate[]) => void;
  onClose: () => void;
}

export function TemplateImportModal({ lang, onImport, onClose }: TemplateImportModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseTemplatesJson(text);
      onImport(parsed);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Failed to parse JSON file.'
            : 'Не удалось прочитать JSON-файл.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCopySample = async () => {
    const ok = await copyToClipboard(SAMPLE_TEMPLATES_JSON);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleDownloadSample = () => {
    downloadTextFile(
      SAMPLE_TEMPLATES_JSON,
      'iron-hud-template-sample.json',
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="fixed inset-0 z-50 hud-backdrop backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-4">
      <div className="hud-surface-elevated rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b hud-border">
          <h3 className="font-mono text-xs font-bold uppercase tracking-widest hud-text">
            {lang === 'en' ? 'IMPORT TEMPLATES (JSON)' : 'ИМПОРТ ШАБЛОНОВ (JSON)'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Schema Hint */}
        <div className="rounded-xl hud-subtle p-2.5 space-y-1">
          <div className="font-mono text-[10px] uppercase hud-text-muted">
            {lang === 'en' ? 'Expected JSON fields' : 'Ожидаемые поля JSON'}
          </div>
          <code className="block font-mono text-[11px] hud-text leading-relaxed break-words">
            name, exercises[&#123; name, sets?, reps?, weight?, note? &#125;]
          </code>
        </div>

        {/* Copyable Sample JSON */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase hud-text-muted">
              {lang === 'en' ? 'Example' : 'Пример'}
            </span>
            <button
              type="button"
              onClick={handleCopySample}
              className="font-mono text-[10px] font-bold uppercase hud-text-secondary hover:hud-text flex items-center gap-1"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 hud-emerald" />
                  {lang === 'en' ? 'Copied' : 'Скопировано'}
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  {lang === 'en' ? 'Copy' : 'Копировать'}
                </>
              )}
            </button>
          </div>
          <pre className="rounded-xl hud-subtle p-2.5 text-[10px] hud-text-secondary overflow-x-auto font-mono leading-relaxed">
            {SAMPLE_TEMPLATES_JSON}
          </pre>
        </div>

        {error && (
          <div className="rounded-xl hud-warn-box p-2.5 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 hud-warn-title shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-primary h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {lang === 'en' ? 'CHOOSE JSON FILE' : 'ВЫБРАТЬ JSON-ФАЙЛ'}
          </button>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {lang === 'en' ? 'DOWNLOAD SAMPLE' : 'СКАЧАТЬ ПРИМЕР'}
          </button>
        </div>
      </div>
    </div>
  );
}
