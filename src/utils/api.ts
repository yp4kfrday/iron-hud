import {
  AppSettings,
  AuthUser,
  CustomWorkoutTemplate,
  MemoryCategory,
  UserMemoryItem,
  WorkoutSession,
} from '../types/workout';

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

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `API error (${res.status})`);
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

export async function registerAccount(email: string, password: string): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return res.user;
}

export async function loginAccount(email: string, password: string): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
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
