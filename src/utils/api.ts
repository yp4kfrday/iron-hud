import {
  AppSettings,
  AuthUser,
  CustomWorkoutTemplate,
  MemoryCategory,
  UserMemoryItem,
  WorkoutSession,
} from '../types/workout';

export class ApiError extends Error {
  status: number;
  retryAfterSec?: number;
  locked?: boolean;

  constructor(message: string, status: number, retryAfterSec?: number, locked?: boolean) {
    super(message);
    this.status = status;
    this.retryAfterSec = retryAfterSec;
    this.locked = locked;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include', // Send HttpOnly session cookie
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init?.headers || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    retryAfterSec?: number;
    locked?: boolean;
  };
  if (!res.ok) {
    throw new ApiError(
      data.error || `API error (${res.status})`,
      res.status,
      typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined,
      typeof data.locked === 'boolean' ? data.locked : undefined
    );
  }
  return data;
}

export async function fetchHealth(): Promise<{
  available: boolean;
  serverCloudAiConfigured: boolean;
}> {
  try {
    const res = await apiFetch<{ ok: boolean; serverCloudAiConfigured: boolean }>('/api/health', {
      method: 'GET',
    });
    return { available: Boolean(res.ok), serverCloudAiConfigured: Boolean(res.serverCloudAiConfigured) };
  } catch {
    return { available: false, serverCloudAiConfigured: false };
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await apiFetch<{ user: AuthUser | null }>('/api/auth/me', { method: 'GET' });
    return res.user;
  } catch {
    return null;
  }
}

export type AuthResponse =
  | { user: AuthUser }
  | { requiresVerification: true; email: string; cooldownSec?: number; lockedSec?: number };

export async function registerAccount(email: string, password: string): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function loginAccount(email: string, password: string): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function verifyEmailCode(email: string, code: string): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
  return res.user;
}

export async function resendVerificationCode(email: string): Promise<{ cooldownSec: number }> {
  const res = await apiFetch<{ ok: boolean; cooldownSec?: number }>('/api/auth/resend-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return { cooldownSec: res.cooldownSec ?? 60 };
}

export async function forgotPassword(email: string): Promise<{ cooldownSec: number }> {
  const res = await apiFetch<{ ok: boolean; cooldownSec?: number }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return { cooldownSec: res.cooldownSec ?? 60 };
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, code, newPassword }),
  });
  return res.user;
}

export async function logoutAccount(): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchUserState(): Promise<{
  settings: Partial<AppSettings>;
  workouts: WorkoutSession[];
  customTemplates: CustomWorkoutTemplate[];
}> {
  const res = await apiFetch<{
    settings?: Partial<AppSettings>;
    workouts?: WorkoutSession[];
    customTemplates?: CustomWorkoutTemplate[];
  }>('/api/state', { method: 'GET' });
  return {
    settings: res.settings ?? {},
    workouts: Array.isArray(res.workouts) ? res.workouts : [],
    customTemplates: Array.isArray(res.customTemplates) ? res.customTemplates : [],
  };
}

export async function syncUserState(
  settings: AppSettings,
  workouts: WorkoutSession[],
  customTemplates?: CustomWorkoutTemplate[]
): Promise<void> {
  // Never transmit client-side API keys to server state
  const { aiApiKey: _omit, ...safeSettings } = settings;
  await apiFetch('/api/state', {
    method: 'PUT',
    body: JSON.stringify({
      settings: safeSettings,
      workouts,
      ...(customTemplates !== undefined ? { customTemplates } : {}),
    }),
  });
}

export async function fetchUserMemory(): Promise<UserMemoryItem[]> {
  const res = await apiFetch<{ items: UserMemoryItem[] }>('/api/memory', { method: 'GET' });
  return Array.isArray(res.items) ? res.items : [];
}

export async function createUserMemory(
  category: MemoryCategory,
  content: string
): Promise<UserMemoryItem> {
  const res = await apiFetch<{ item: UserMemoryItem }>('/api/memory', {
    method: 'POST',
    body: JSON.stringify({ category, content }),
  });
  return res.item;
}

export async function deleteUserMemory(id: string): Promise<void> {
  await apiFetch('/api/memory/' + encodeURIComponent(id), { method: 'DELETE' });
}

export async function clearUserMemory(): Promise<void> {
  await apiFetch('/api/memory', { method: 'DELETE' });
}

export async function exportUserMemory(): Promise<string> {
  const res = await apiFetch<Record<string, unknown>>('/api/memory/export', { method: 'GET' });
  return JSON.stringify(res, null, 2);
}

export async function callServerAiProxy(payload: {
  provider: string;
  baseUrl: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
}): Promise<{
  choices?: Array<{ message?: { content?: string; reasoning?: string; reasoning_content?: string } }>;
  message?: { content?: string; thinking?: string };
}> {
  return apiFetch('/api/ai/proxy', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
