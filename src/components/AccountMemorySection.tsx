import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  Download,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AuthUser,
  Language,
  MemoryCategory,
  SyncStatus,
  UserMemoryItem,
} from '../types/workout';
import { ApiError, AuthResponse } from '../utils/api';
import { downloadTextFile } from '../utils/export';

interface AccountMemorySectionProps {
  lang: Language;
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
}: AccountMemorySectionProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'none' | 'email' | 'code'>('none');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const [category, setCategory] = useState<MemoryCategory>('goal');
  const [memText, setMemText] = useState('');
  const [memBusy, setMemBusy] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = window.setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSec]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setResendNotice(null);

    if (authMode === 'register' && password !== confirmPassword) {
      setAuthError(lang === 'en' ? 'Passwords do not match.' : 'Пароли не совпадают.');
      return;
    }

    setAuthBusy(true);
    try {
      const res =
        authMode === 'login' ? await onLogin(email, password) : await onRegister(email, password);
      setPassword('');
      setConfirmPassword('');
      if ('requiresVerification' in res && res.requiresVerification) {
        setPendingVerifyEmail(res.email);
        setOtpCode('');
        setResendCooldown(res.cooldownSec ?? 60);
        setLockoutSec(res.lockedSec ?? 0);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Auth error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerifyEmail || lockoutSec > 0) return;
    setAuthError(null);
    setResendNotice(null);
    setAuthBusy(true);
    try {
      await onVerifyEmail(pendingVerifyEmail, otpCode.trim());
      setPendingVerifyEmail(null);
      setOtpCode('');
      setResendCooldown(0);
      setLockoutSec(0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.retryAfterSec) {
        setLockoutSec(err.retryAfterSec);
        setResendCooldown((prev) => Math.max(prev, err.retryAfterSec ?? 0));
      }
      setAuthError(err instanceof Error ? err.message : 'Verification error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResend = async () => {
    if (!pendingVerifyEmail || lockoutSec > 0 || resendCooldown > 0 || resendBusy) return;
    setAuthError(null);
    setResendNotice(null);
    setResendBusy(true);
    try {
      const res = await onResendCode(pendingVerifyEmail);
      setResendCooldown(res.cooldownSec ?? 60);
      setResendNotice(
        lang === 'en' ? 'New 6-digit code sent.' : 'Новый 6-значный код отправлен.'
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.retryAfterSec) {
        if (err.locked) {
          setLockoutSec(err.retryAfterSec);
        }
        setResendCooldown(err.retryAfterSec);
      }
      setAuthError(err instanceof Error ? err.message : 'Failed to resend code');
    } finally {
      setResendBusy(false);
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed) return;
    setAuthError(null);
    setResendNotice(null);
    setAuthBusy(true);
    try {
      const res = await onForgotPassword(trimmed);
      setResetEmail(trimmed);
      setResetStep('code');
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResendCooldown(res.cooldownSec ?? 60);
      setResendNotice(
        lang === 'en'
          ? 'If this email exists, a 6-digit reset code was sent.'
          : 'Если аккаунт существует, 6-значный код сброса отправлен.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to request reset code');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendResetCode = async () => {
    if (!resetEmail || lockoutSec > 0 || resendCooldown > 0 || resendBusy) return;
    setAuthError(null);
    setResendNotice(null);
    setResendBusy(true);
    try {
      const res = await onForgotPassword(resetEmail);
      setResendCooldown(res.cooldownSec ?? 60);
      setResendNotice(
        lang === 'en'
          ? 'If this email exists, a new reset code was sent.'
          : 'Если аккаунт существует, новый код сброса отправлен.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to resend reset code');
    } finally {
      setResendBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail || lockoutSec > 0) return;
    setAuthError(null);
    setResendNotice(null);

    if (newPassword !== confirmNewPassword) {
      setAuthError(lang === 'en' ? 'Passwords do not match.' : 'Пароли не совпадают.');
      return;
    }

    setAuthBusy(true);
    try {
      await onResetPassword(resetEmail, otpCode.trim(), newPassword);
      setResetStep('none');
      setResetEmail('');
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResendCooldown(0);
      setLockoutSec(0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.retryAfterSec) {
        setLockoutSec(err.retryAfterSec);
        setResendCooldown((prev) => Math.max(prev, err.retryAfterSec ?? 0));
      }
      setAuthError(err instanceof Error ? err.message : 'Password reset failed');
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
                <div className="font-mono text-[10px] flex items-center gap-1.5 mt-0.5">
                  {syncStatus === 'syncing' ? (
                    <span className="hud-text-secondary inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {lang === 'en' ? 'Syncing with server...' : 'Синхронизация с сервером...'}
                    </span>
                  ) : syncStatus === 'error' ? (
                    <span className="hud-warn-title inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {lang === 'en' ? 'Sync paused (error)' : 'Ошибка синхронизации'}
                    </span>
                  ) : (
                    <span className="hud-emerald">
                      {lang === 'en'
                        ? 'Synced per userId • HttpOnly cookie'
                        : 'Синхронизировано по userId • HttpOnly cookie'}
                    </span>
                  )}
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
            {syncStatus === 'error' && (
              <div className="rounded-xl hud-warn-box p-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate">
                  {syncError ||
                    (lang === 'en'
                      ? 'Could not reach server. Local changes are held without overwriting.'
                      : 'Нет связи с сервером. Серверные данные защищены от перезаписи.')}
                </span>
                <button
                  type="button"
                  onClick={() => void onRetrySync()}
                  className="btn-secondary h-7 px-2 rounded-lg font-mono text-[10px] font-bold uppercase flex items-center gap-1 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  {lang === 'en' ? 'RETRY' : 'ПОВТОР'}
                </button>
              </div>
            )}
            {serverCloudAiConfigured && (
              <p className="font-mono text-[10px] hud-emerald">
                {lang === 'en'
                  ? 'Server-side Cloud AI proxy active (no client API key needed).'
                  : 'Серверный прокси облачного ИИ активен (API-ключ хранится на сервере).'}
              </p>
            )}
          </div>
        ) : backendAvailable && pendingVerifyEmail ? (
          <form onSubmit={handleVerifySubmit} className="space-y-2.5">
            <div className="rounded-xl hud-subtle p-2.5 space-y-1">
              <div className="font-mono text-[10px] uppercase hud-emerald flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                {lang === 'en' ? 'EMAIL VERIFICATION' : 'ПОДТВЕРЖДЕНИЕ EMAIL'}
              </div>
              <p className="text-xs hud-text-secondary">
                {lang === 'en'
                  ? `Enter the 6-digit code sent to ${pendingVerifyEmail}`
                  : `Введите 6-значный код, отправленный на ${pendingVerifyEmail}`}
              </p>
            </div>

            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="hud-input w-full h-11 rounded-xl px-3 text-center text-lg font-mono font-bold tracking-[0.4em] tabular-nums"
            />

            {lockoutSec > 0 ? (
              <div className="rounded-xl hud-warn-box px-2.5 py-2 text-[11px] tabular-nums">
                {lang === 'en'
                  ? `Too many wrong attempts. Verification locked for ${lockoutSec}s.`
                  : `Слишком много неверных попыток. Блокировка на ${lockoutSec}с.`}
              </div>
            ) : (
              authError && (
                <div className="rounded-xl hud-warn-box px-2.5 py-2 text-[11px]">{authError}</div>
              )
            )}
            {resendNotice && (
              <div className="rounded-xl hud-badge-emerald px-2.5 py-2 text-[11px]">
                {resendNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy || lockoutSec > 0 || otpCode.length !== 6}
              className="btn-primary w-full h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider"
            >
              {authBusy
                ? '...'
                : lockoutSec > 0
                  ? lang === 'en'
                    ? `LOCKED (${lockoutSec}s)`
                    : `БЛОК (${lockoutSec}с)`
                  : lang === 'en'
                    ? 'VERIFY'
                    : 'ПОДТВЕРДИТЬ'}
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setPendingVerifyEmail(null);
                  setOtpCode('');
                  setLockoutSec(0);
                  setAuthError(null);
                  setResendNotice(null);
                }}
                className="font-mono text-[10px] uppercase hud-text-muted hover:hud-text flex items-center gap-1"
              >
                <ArrowLeft className="w-3 h-3" />
                {lang === 'en' ? 'Back' : 'Назад'}
              </button>

              <button
                type="button"
                disabled={lockoutSec > 0 || resendCooldown > 0 || resendBusy}
                onClick={() => void handleResend()}
                className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase tabular-nums"
              >
                {lockoutSec > 0 || resendCooldown > 0
                  ? lang === 'en'
                    ? `RESEND (${Math.max(lockoutSec, resendCooldown)}s)`
                    : `ПОВТОРИТЬ (${Math.max(lockoutSec, resendCooldown)}с)`
                  : lang === 'en'
                    ? 'RESEND CODE'
                    : 'ОТПРАВИТЬ СНОВА'}
              </button>
            </div>
          </form>
        ) : backendAvailable && resetStep === 'email' ? (
          <form onSubmit={handleRequestPasswordReset} className="space-y-2.5">
            <div className="rounded-xl hud-subtle p-2.5 space-y-1">
              <div className="font-mono text-[10px] uppercase hud-emerald flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                {lang === 'en' ? 'RESET PASSWORD' : 'СБРОС ПАРОЛЯ'}
              </div>
              <p className="text-xs hud-text-secondary">
                {lang === 'en'
                  ? 'Enter your email and we will send a 6-digit reset code.'
                  : 'Укажите email — мы отправим 6-значный код для сброса пароля.'}
              </p>
            </div>

            <input
              type="email"
              required
              autoComplete="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="you@example.com"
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
              {authBusy ? '...' : lang === 'en' ? 'SEND CODE' : 'ОТПРАВИТЬ КОД'}
            </button>

            <button
              type="button"
              onClick={() => {
                setResetStep('none');
                setAuthError(null);
                setResendNotice(null);
              }}
              className="font-mono text-[10px] uppercase hud-text-muted hover:hud-text flex items-center gap-1"
            >
              <ArrowLeft className="w-3 h-3" />
              {lang === 'en' ? 'Back to sign in' : 'Назад ко входу'}
            </button>
          </form>
        ) : backendAvailable && resetStep === 'code' ? (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-2.5">
            <div className="rounded-xl hud-subtle p-2.5 space-y-1">
              <div className="font-mono text-[10px] uppercase hud-emerald flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                {lang === 'en' ? 'SET NEW PASSWORD' : 'НОВЫЙ ПАРОЛЬ'}
              </div>
              <p className="text-xs hud-text-secondary">
                {lang === 'en'
                  ? `Enter the 6-digit code for ${resetEmail} and choose a new password.`
                  : `Введите 6-значный код для ${resetEmail} и задайте новый пароль.`}
              </p>
            </div>

            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="hud-input w-full h-11 rounded-xl px-3 text-center text-lg font-mono font-bold tracking-[0.4em] tabular-nums"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={lang === 'en' ? 'New password (min 8 chars)' : 'Новый пароль (от 8 символов)'}
              className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder={lang === 'en' ? 'Confirm new password' : 'Повторите новый пароль'}
              className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
            />

            {lockoutSec > 0 ? (
              <div className="rounded-xl hud-warn-box px-2.5 py-2 text-[11px] tabular-nums">
                {lang === 'en'
                  ? `Too many wrong attempts. Reset locked for ${lockoutSec}s.`
                  : `Слишком много неверных попыток. Блокировка на ${lockoutSec}с.`}
              </div>
            ) : (
              authError && (
                <div className="rounded-xl hud-warn-box px-2.5 py-2 text-[11px]">{authError}</div>
              )
            )}
            {resendNotice && (
              <div className="rounded-xl hud-badge-emerald px-2.5 py-2 text-[11px]">
                {resendNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy || lockoutSec > 0 || otpCode.length !== 6}
              className="btn-primary w-full h-10 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider"
            >
              {authBusy
                ? '...'
                : lockoutSec > 0
                  ? lang === 'en'
                    ? `LOCKED (${lockoutSec}s)`
                    : `БЛОК (${lockoutSec}с)`
                  : lang === 'en'
                    ? 'RESET PASSWORD'
                    : 'СМЕНИТЬ ПАРОЛЬ'}
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setResetStep('none');
                  setOtpCode('');
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setLockoutSec(0);
                  setAuthError(null);
                  setResendNotice(null);
                }}
                className="font-mono text-[10px] uppercase hud-text-muted hover:hud-text flex items-center gap-1"
              >
                <ArrowLeft className="w-3 h-3" />
                {lang === 'en' ? 'Back' : 'Назад'}
              </button>

              <button
                type="button"
                disabled={lockoutSec > 0 || resendCooldown > 0 || resendBusy}
                onClick={() => void handleResendResetCode()}
                className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase tabular-nums"
              >
                {lockoutSec > 0 || resendCooldown > 0
                  ? lang === 'en'
                    ? `RESEND (${Math.max(lockoutSec, resendCooldown)}s)`
                    : `ПОВТОРИТЬ (${Math.max(lockoutSec, resendCooldown)}с)`
                  : lang === 'en'
                    ? 'RESEND CODE'
                    : 'ОТПРАВИТЬ СНОВА'}
              </button>
            </div>
          </form>
        ) : backendAvailable ? (
          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setConfirmPassword('');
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
                  setConfirmPassword('');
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
            {authMode === 'register' && (
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={lang === 'en' ? 'Confirm password' : 'Повторите пароль'}
                className="hud-input w-full h-10 rounded-xl px-3 text-xs font-mono"
              />
            )}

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

            {authMode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email.trim());
                    setResetStep('email');
                    setAuthError(null);
                    setResendNotice(null);
                    setLockoutSec(0);
                  }}
                  className="font-mono text-[10px] uppercase tracking-wider hud-text-muted hover:hud-text transition-colors"
                >
                  {lang === 'en' ? 'Forgot password?' : 'Забыли пароль?'}
                </button>
              </div>
            )}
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
