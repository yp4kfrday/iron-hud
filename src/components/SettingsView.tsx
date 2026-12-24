import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  PlugZap,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AIProviderPreset,
  AppSettings,
  AuthUser,
  Language,
  MemoryCategory,
  SyncStatus,
  ThemeMode,
  UserMemoryItem,
  WorkoutSession,
} from '../types/workout';
import { AccountSection, AiMemorySection } from './AccountMemorySection';
import { AuthResponse } from '../utils/api';
import { downloadTextFile } from '../utils/export';
import { t } from '../utils/i18n';
import { formatShortModelName, testAIConnection } from '../utils/llm';
import { createBackupJson, parseBackupJson } from '../utils/storage';

interface SettingsViewProps {
  settings: AppSettings;
  history: WorkoutSession[];
  backendAvailable: boolean;
  serverCloudAiConfigured: boolean;
  user: AuthUser | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  onRetrySync: () => Promise<void>;
  memoryItems: UserMemoryItem[];
  onLogin: (email: string, password: string) => Promise<AuthResponse>;
  onRegister: (email: string, password: string) => Promise<AuthResponse>;
  onVerifyEmail: (email: string, code: string) => Promise<void>;
  onResendCode: (email: string) => Promise<{ cooldownSec: number }>;
  onForgotPassword: (email: string) => Promise<{ cooldownSec: number }>;
  onResetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onAddMemory: (category: MemoryCategory, content: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearMemory: () => Promise<void>;
  onExportMemory: () => Promise<string>;
  onChangeSettings: (next: AppSettings) => void;
  onImportData: (history: WorkoutSession[], importedSettings?: AppSettings) => void;
  onResetAll: () => void;
}

const PROVIDER_PRESETS: Array<{
  id: AIProviderPreset;
  labelRu: string;
  labelEn: string;
  baseUrl: string;
  defaultModel: string;
  keyHintRu: string;
  keyHintEn: string;
}> = [
  {
    id: 'ollama',
    labelRu: 'Локальная LLM (Ollama)',
    labelEn: 'Local LLM (Ollama)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    keyHintRu: 'Опционально (пустое поле → "local")',
    keyHintEn: 'Optional (empty → "local")',
  },
  {
    id: 'lmstudio',
    labelRu: 'Локальная LLM (LM Studio)',
    labelEn: 'Local LLM (LM Studio)',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    keyHintRu: 'Опционально (пустое поле → "local")',
    keyHintEn: 'Optional (empty → "local")',
  },
  {
    id: 'cloud',
    labelRu: 'Облачный API (OpenAI-compatible)',
    labelEn: 'Cloud API (OpenAI-compatible)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    keyHintRu: 'Требуется API-ключ провайдера',
    keyHintEn: 'Provider API key required',
  },
];

export function SettingsView({
  settings,
  history,
  backendAvailable,
  serverCloudAiConfigured,
  user,
  syncStatus,
  syncError,
  onRetrySync,
  memoryItems,
  onLogin,
  onRegister,
  onVerifyEmail,
  onResendCode,
  onForgotPassword,
  onResetPassword,
  onLogout,
  onAddMemory,
  onDeleteMemory,
  onClearMemory,
  onExportMemory,
  onChangeSettings,
  onImportData,
  onResetAll,
}: SettingsViewProps) {
  const lang = settings.language;

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    hint?: string;
    models?: string[];
  } | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [obsidianOpen, setObsidianOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAvailableModels([]);
  }, [settings.aiBaseUrl, settings.aiProvider]);

  const selectProvider = (presetId: AIProviderPreset) => {
    const found = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setTestResult(null);
    setAvailableModels([]);
    onChangeSettings({
      ...settings,
      aiProvider: presetId,
      aiBaseUrl: found.baseUrl,
      aiModel: found.defaultModel,
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    setAvailableModels([]);
    const res = await testAIConnection(settings);
    setTestResult(res);
    setAvailableModels(res.models ?? []);
    setTesting(false);
  };

  const handleExportBackup = () => {
    const json = createBackupJson(history, settings);
    const date = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `iron-hud-backup-${date}.json`, 'application/json;charset=utf-8');
    setBackupStatus(t(lang, 'backupSaved'));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      onImportData(parsed.history, parsed.settings);
      setBackupStatus(`${t(lang, 'backupImported')} ${parsed.history.length}.`);
    } catch (err) {
      setBackupStatus(err instanceof Error ? err.message : t(lang, 'backupReadError'));
    } finally {
      e.target.value = '';
    }
  };

  const currentProvider =
    PROVIDER_PRESETS.find((p) => p.id === settings.aiProvider) || PROVIDER_PRESETS[0];

  const providerShortLabel =
    settings.aiProvider === 'ollama'
      ? 'Ollama'
      : settings.aiProvider === 'lmstudio'
        ? 'LM Studio'
        : lang === 'en'
          ? 'Cloud API'
          : 'Облачный API';
  const hasModelOrKey = Boolean(settings.aiModel.trim() || settings.aiApiKey.trim() || settings.aiBaseUrl.trim());
  const aiSummary = !hasModelOrKey
    ? serverCloudAiConfigured
      ? lang === 'en'
        ? 'Server Cloud AI'
        : 'Серверный облачный ИИ'
      : lang === 'en'
        ? 'Local analysis (no API key)'
        : 'Локальный разбор (без API-ключа)'
    : `${providerShortLabel} • ${formatShortModelName(settings.aiModel || currentProvider.defaultModel)}`;
  const obsidianSummary = [
    settings.obsidianVault.trim() || 'Vault',
    settings.obsidianFolder.trim() || (lang === 'en' ? 'Workouts' : 'Тренировки'),
  ].join(' / ');

  return (
    <div className="space-y-3.5 pb-28 md:pb-10">
      <header className="pb-2 border-b hud-border">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
          {t(lang, 'settingsSubtitle')}
        </div>
        <h1 className="text-base font-bold hud-text tracking-tight mt-0.5">
          {t(lang, 'settingsTitle')}
        </h1>
      </header>

      <AccountSection
        lang={lang}
        backendAvailable={backendAvailable}
        serverCloudAiConfigured={serverCloudAiConfigured}
        user={user}
        syncStatus={syncStatus}
        syncError={syncError}
        onRetrySync={onRetrySync}
        onLogin={onLogin}
        onRegister={onRegister}
        onVerifyEmail={onVerifyEmail}
        onResendCode={onResendCode}
        onForgotPassword={onForgotPassword}
        onResetPassword={onResetPassword}
        onLogout={onLogout}
      />

      {/* Appearance & Language */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
          {t(lang, 'secAppearance')}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase hud-text-muted">
              {t(lang, 'themeLabel')}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, theme: mode })}
                  className={`h-9 rounded-lg font-mono text-[10px] font-bold uppercase ${
                    settings.theme === mode ? 'hud-seg-active' : 'hud-pill'
                  }`}
                >
                  {mode === 'dark' ? t(lang, 'themeDark') : t(lang, 'themeLight')}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase hud-text-muted">
              {t(lang, 'langLabel')}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['ru', 'en'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, language: code })}
                  className={`h-9 rounded-lg font-mono text-[10px] font-bold uppercase ${
                    settings.language === code ? 'hud-seg-active' : 'hud-pill'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Rest Timer & Feedback */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
          {t(lang, 'secTimer')}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="hud-text-muted">{t(lang, 'defaultRestLabel')}</span>
            <span className="font-bold hud-text tabular-nums">
              {settings.defaultRestSec} {t(lang, 'secFull')}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[60, 90, 120, 180].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeSettings({ ...settings, defaultRestSec: sec })}
                className={`h-9 rounded-lg font-mono text-xs font-bold tabular-nums ${
                  settings.defaultRestSec === sec ? 'hud-seg-active' : 'hud-pill'
                }`}
              >
                {sec}
                {t(lang, 'secShort')}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t hud-border">
          <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
            <div>
              <div className="text-xs font-bold hud-text">{t(lang, 'soundLabel')}</div>
              <div className="text-[11px] hud-text-muted">{t(lang, 'soundDesc')}</div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onChangeSettings({ ...settings, soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
            <div>
              <div className="text-xs font-bold hud-text">{t(lang, 'hapticsLabel')}</div>
              <div className="text-[11px] hud-text-muted">{t(lang, 'hapticsDesc')}</div>
            </div>
            <input
              type="checkbox"
              checked={settings.hapticsEnabled}
              onChange={(e) => onChangeSettings({ ...settings, hapticsEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>
      </section>

      {/* 03 // AI Memory */}
      <AiMemorySection
        lang={lang}
        memoryItems={memoryItems}
        onAddMemory={onAddMemory}
        onDeleteMemory={onDeleteMemory}
        onClearMemory={onClearMemory}
        onExportMemory={onExportMemory}
      />

      {/* 04 // AI Provider (Collapsible) */}
      <section className="hud-surface rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setAiOpen((v) => !v)}
          aria-expanded={aiOpen}
          className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)]/40 transition-colors"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
              {t(lang, 'secAi')}
            </div>
            <div className="font-mono text-xs hud-text-secondary truncate">{aiSummary}</div>
          </div>
          <ChevronDown
            className={`w-4 h-4 hud-text-muted shrink-0 transition-transform duration-200 ${
              aiOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {aiOpen && (
          <div className="px-3.5 pb-3.5 pt-3 border-t hud-border space-y-3">
            <div className="grid grid-cols-1 gap-1.5">
              {PROVIDER_PRESETS.map((p) => {
                const active = settings.aiProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectProvider(p.id)}
                    className={`h-10 px-3 rounded-xl text-left font-mono text-[11px] font-bold flex items-center justify-between ${
                      active ? 'hud-seg-active' : 'hud-pill'
                    }`}
                  >
                    <span>{lang === 'en' ? p.labelEn : p.labelRu}</span>
                    <span className={active ? 'hud-emerald' : 'hud-text-muted'}>
                      {active ? '●' : '○'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block font-mono text-[10px] uppercase hud-text-muted mb-1">
                  Base URL
                </label>
                <input
                  type="url"
                  value={settings.aiBaseUrl}
                  onChange={(e) => onChangeSettings({ ...settings, aiBaseUrl: e.target.value })}
                  placeholder={currentProvider.baseUrl}
                  className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase hud-text-muted mb-1">
                  {t(lang, 'modelLabel')}
                </label>
                <input
                  type="text"
                  value={settings.aiModel}
                  onChange={(e) => onChangeSettings({ ...settings, aiModel: e.target.value })}
                  placeholder={currentProvider.defaultModel}
                  className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
                />
                {availableModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {availableModels.map((modelId) => {
                      const selected = settings.aiModel.trim() === modelId;
                      return (
                        <button
                          key={modelId}
                          type="button"
                          onClick={() => onChangeSettings({ ...settings, aiModel: modelId })}
                          className={`px-2.5 py-1 rounded-lg font-mono text-[10px] active:scale-95 ${
                            selected ? 'hud-seg-active font-bold' : 'hud-pill'
                          }`}
                        >
                          {modelId}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase hud-text-muted mb-1">
                  {t(lang, 'apiKeyLabel')}{' '}
                  <span className="normal-case opacity-75">
                    • {lang === 'en' ? currentProvider.keyHintEn : currentProvider.keyHintRu}
                  </span>
                </label>
                <input
                  type="password"
                  value={settings.aiApiKey}
                  onChange={(e) => onChangeSettings({ ...settings, aiApiKey: e.target.value })}
                  placeholder={settings.aiProvider === 'cloud' ? 'sk-...' : 'local'}
                  className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="btn-secondary w-full h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2"
            >
              {testing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t(lang, 'testingConnBtn')}
                </>
              ) : (
                <>
                  <PlugZap className="w-3.5 h-3.5" />
                  {t(lang, 'testConnBtn')}
                </>
              )}
            </button>

            {testResult && (
              <div
                className={`rounded-xl p-3 text-xs space-y-1 ${
                  testResult.ok ? 'hud-badge-emerald' : 'hud-warn-box'
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono font-bold text-[11px]">
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{testResult.message}</span>
                </div>
                {testResult.hint && (
                  <p className="text-[11px] opacity-85 leading-relaxed pl-5">{testResult.hint}</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 05 // Obsidian Settings (Collapsible) */}
      <section className="hud-surface rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setObsidianOpen((v) => !v)}
          aria-expanded={obsidianOpen}
          className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)]/40 transition-colors"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
              {t(lang, 'secObsidian')}
            </div>
            <div className="font-mono text-xs hud-text-secondary truncate">{obsidianSummary}</div>
          </div>
          <ChevronDown
            className={`w-4 h-4 hud-text-muted shrink-0 transition-transform duration-200 ${
              obsidianOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {obsidianOpen && (
          <div className="px-3.5 pb-3.5 pt-3 border-t hud-border">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-mono text-[10px] uppercase hud-text-muted mb-1">
                  {t(lang, 'vaultLabel')}
                </label>
                <input
                  type="text"
                  value={settings.obsidianVault}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, obsidianVault: e.target.value })
                  }
                  placeholder="Vault"
                  className="hud-input w-full h-10 rounded-xl px-3 text-xs"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase hud-text-muted mb-1">
                  {t(lang, 'folderLabel')}
                </label>
                <input
                  type="text"
                  value={settings.obsidianFolder}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, obsidianFolder: e.target.value })
                  }
                  placeholder={lang === 'en' ? 'Workouts' : 'Тренировки'}
                  className="hud-input w-full h-10 rounded-xl px-3 text-xs"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 06 // Backup & Reset */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted">
          {t(lang, 'secData')}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {t(lang, 'exportJsonBtn')}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary h-10 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {t(lang, 'importJsonBtn')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {backupStatus && <p className="font-mono text-[11px] hud-text-secondary">{backupStatus}</p>}

        <div className="pt-3 border-t hud-border">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="btn-danger-subtle w-full h-9 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t(lang, 'clearHistoryBtn')}
            </button>
          ) : (
            <div className="rounded-xl hud-badge-rose p-2.5 flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold">{t(lang, 'clearConfirmText')}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="btn-secondary h-8 px-3 rounded-lg font-mono text-[10px] font-bold"
                >
                  {t(lang, 'cancelBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                  }}
                  className="btn-danger-subtle h-8 px-3 rounded-lg font-mono text-[10px] font-bold"
                >
                  {t(lang, 'deleteBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
