import { useState } from 'react';
import { Brain, Download, LogIn, LogOut, Plus, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { AuthUser, Language, MemoryCategory, UserMemoryItem } from '../types/workout';
import { downloadTextFile } from '../utils/export';

interface AccountMemorySectionProps {
  lang: Language;
  backendAvailable: boolean;
  serverCloudAiConfigured: boolean;
  user: AuthUser | null;
  memoryItems: UserMemoryItem[];
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onAddMemory: (category: MemoryCategory, content: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearMemory: () => Promise<void>;
  onExportMemory: () => Promise<string>;
}

const CATEGORIES: Array<{ id: MemoryCategory; ru: string; en: string }> = [
  { id: 'goal', ru: 'Цель', en: 'Goal' },
  { id: 'injury', ru: 'Травма', en: 'Injury' },
  { id: 'preference', ru: 'Предпочтение', en: 'Preference' },
  { id: 'note', ru: 'Заметка', en: 'Note' },
];

export function AccountMemorySection({
  lang,
  backendAvailable,
  serverCloudAiConfigured,
  user,
  memoryItems,
  onLogin,
  onRegister,
  onLogout,
  onAddMemory,
  onDeleteMemory,
  onClearMemory,
  onExportMemory,
}: AccountMemorySectionProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [category, setCategory] = useState<MemoryCategory>('goal');
  const [memText, setMemText] = useState('');
  const [memBusy, setMemBusy] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await onLogin(email, password);
      } else {
        await onRegister(email, password);
      }
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Auth error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memText.trim()) return;
    setMemBusy(true);
    try {
      await onAddMemory(category, memText.trim());
      setMemText('');
    } finally {
      setMemBusy(false);
    }
  };

  const handleExport = async () => {
    const json = await onExportMemory();
    const date = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `iron-hud-memory-${date}.json`, 'application/json;charset=utf-8');
  };

  return (
    <>
      {/* Account & Cloud Sync */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 hud-emerald" />
            {lang === 'en' ? '00 // ACCOUNT & SYNC' : '00 // АККАУНТ И СИНХРОНИЗАЦИЯ'}
          </div>
          <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded-md hud-subtle hud-text-secondary">
            {user
              ? 'HTTPONLY JWT'
              : backendAvailable
                ? lang === 'en'
                  ? 'GUEST MODE'
                  : 'ГОСТЕВОЙ РЕЖИМ'
                : lang === 'en'
                  ? 'LOCAL ONLY'
                  : 'ОФФЛАЙН'}
          </span>
        </div>

        {user ? (
          <div className="space-y-2.5">
            <div className="rounded-xl hud-subtle p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold hud-text truncate">{user.email}</div>
                <div className="font-mono text-[10px] hud-emerald">
                  {lang === 'en'
                    ? 'Synced per userId • HttpOnly cookie'
                    : 'Синхронизация по userId • HttpOnly cookie'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1 shrink-0"
              >
                <LogOut className="w-3 h-3" />
                {lang === 'en' ? 'LOGOUT' : 'ВЫЙТИ'}
              </button>
            </div>
            {serverCloudAiConfigured && (
              <p className="font-mono text-[10px] hud-emerald">
                {lang === 'en'
                  ? 'Server-side Cloud AI proxy active (no client API key needed).'
                  : 'Серверный прокси облачного ИИ активен (API-ключ хранится на сервере).'}
              </p>
            )}
          </div>
        ) : backendAvailable ? (
          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`h-8 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center justify-center gap-1 ${
                  authMode === 'login' ? 'hud-pill-active' : 'hud-pill'
                }`}
              >
                <LogIn className="w-3 h-3" />
                {lang === 'en' ? 'Sign in' : 'Вход'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`h-8 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center justify-center gap-1 ${
                  authMode === 'register' ? 'hud-pill-active' : 'hud-pill'
                }`}
              >
                <UserPlus className="w-3 h-3" />
                {lang === 'en' ? 'Register' : 'Регистрация'}
              </button>
            </div>

            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={lang === 'en' ? 'Password (min 8 chars)' : 'Пароль (от 8 символов)'}
              className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
            />

            {authError && (
              <div className="rounded-xl hud-warn-box px-2.5 py-2 text-[11px]">{authError}</div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="btn-primary w-full h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider"
            >
              {authBusy
                ? '...'
                : authMode === 'login'
                  ? lang === 'en'
                    ? 'SIGN IN'
                    : 'ВОЙТИ'
                  : lang === 'en'
                    ? 'CREATE ACCOUNT'
                    : 'СОЗДАТЬ АККАУНТ'}
            </button>
          </form>
        ) : (
          <p className="text-xs hud-text-muted leading-relaxed">
            {lang === 'en'
              ? 'Running in local guest mode. Start the API server (npm run dev:server) to enable HttpOnly auth, cloud sync, and server-side AI keys.'
              : 'Приложение работает в локальном гостевом режиме. Запустите API-сервер (npm run dev:server), чтобы включить вход через HttpOnly cookie, синхронизацию и серверные ключи ИИ.'}
          </p>
        )}
      </section>

      {/* Explicit AI Memory (strictly scoped by userId / guest) */}
      <section className="hud-surface rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] hud-text-muted flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" />
            {lang === 'en' ? 'AI MEMORY (EXPLICIT)' : 'ПАМЯТЬ ИИ (ЯВНАЯ)'}
          </div>
          <span className="font-mono text-[10px] hud-text-muted tabular-nums">
            {memoryItems.length}
          </span>
        </div>

        <form onSubmit={handleAddMemory} className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-2 py-1 rounded-lg font-mono text-[10px] uppercase font-bold ${
                  category === c.id ? 'hud-pill-active' : 'hud-pill'
                }`}
              >
                {lang === 'en' ? c.en : c.ru}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              maxLength={240}
              value={memText}
              onChange={(e) => setMemText(e.target.value)}
              placeholder={
                lang === 'en'
                  ? 'e.g. Protect right shoulder on bench press'
                  : 'Напр.: берегу правое плечо на жимах'
              }
              className="hud-input flex-1 h-10 rounded-xl px-3 text-xs"
            />
            <button
              type="submit"
              disabled={memBusy || !memText.trim()}
              className="btn-primary h-10 px-3 rounded-xl flex items-center justify-center shrink-0"
              aria-label="Add memory"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        {memoryItems.length > 0 && (
          <div className="space-y-1.5">
            {memoryItems.map((item) => {
              const cat = CATEGORIES.find((c) => c.id === item.category);
              return (
                <div
                  key={item.id}
                  className="rounded-xl hud-subtle px-2.5 py-2 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="font-mono text-[9px] uppercase hud-text-muted">
                      {cat ? (lang === 'en' ? cat.en : cat.ru) : item.category}
                    </span>
                    <p className="text-xs hud-text leading-snug break-words">{item.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteMemory(item.id)}
                    className="hud-text-muted hover:hud-text p-1 shrink-0"
                    aria-label="Delete memory"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="btn-secondary h-9 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                {lang === 'en' ? 'EXPORT MEMORY' : 'ЭКСПОРТ ПАМЯТИ'}
              </button>
              <button
                type="button"
                onClick={() => void onClearMemory()}
                className="btn-danger-ghost h-9 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'en' ? 'CLEAR MEMORY' : 'ОЧИСТИТЬ ПАМЯТЬ'}
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
