import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, sanitizePlainText, verifyPassword } from './security.js';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface JobFunnelItem {
  id: string;
  company: string;
  role: string;
  stage: string;
  updatedAt: string;
}

export interface UserStructuredState {
  userId: string;
  settings: Record<string, unknown>;
  workouts: unknown[];
  customTemplates: unknown[];
  jobFunnel: JobFunnelItem[];
  updatedAt: string;
}

export type MemoryCategory = 'preference' | 'injury' | 'goal' | 'note';

export interface UserMemoryItem {
  id: string;
  userId: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface PersistedDb {
  version: number;
  users: StoredUser[];
  states: Record<string, UserStructuredState>; // keyed strictly by userId
  memories: Record<string, UserMemoryItem[]>; // keyed strictly by userId
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'server', '.data'));
const DB_FILE = path.join(DATA_DIR, 'store.json');

function createEmptyDb(): PersistedDb {
  return { version: 1, users: [], states: {}, memories: {} };
}

export class UserStore {
  private db: PersistedDb;

  constructor() {
    this.db = this.load();
  }

  private load(): PersistedDb {
    try {
      if (!fs.existsSync(DB_FILE)) return createEmptyDb();
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDb>;
      return {
        version: 1,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        states: parsed.states && typeof parsed.states === 'object' ? parsed.states : {},
        memories: parsed.memories && typeof parsed.memories === 'object' ? parsed.memories : {},
      };
    } catch {
      return createEmptyDb();
    }
  }

  private save(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const lockFile = `${DB_FILE}.lock`;
    let lockFd: number | null = null;

    // Acquire exclusive lockfile (with stale-lock recovery > 5s)
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        lockFd = fs.openSync(lockFile, 'wx');
        break;
      } catch {
        try {
          const stat = fs.statSync(lockFile);
          if (Date.now() - stat.mtimeMs > 5000) {
            fs.unlinkSync(lockFile);
          }
        } catch {
          // lock already released
        }
      }
    }

    try {
      const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
      const fd = fs.openSync(tmp, 'w', 0o600);
      try {
        fs.writeFileSync(fd, JSON.stringify(this.db, null, 2), 'utf8');
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, DB_FILE);
    } finally {
      if (lockFd !== null) {
        try {
          fs.closeSync(lockFd);
          fs.unlinkSync(lockFile);
        } catch {
          // ignore cleanup error
        }
      }
    }
  }

  // --- Auth / Users ---

  registerUser(emailRaw: string, password: string): { ok: true; user: { id: string; email: string } } | { ok: false; error: string } {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      return { ok: false, error: 'Invalid email address.' };
    }
    if (password.length < 8 || password.length > 128) {
      return { ok: false, error: 'Password must be 8–128 characters.' };
    }
    if (this.db.users.some((u) => u.email === email)) {
      return { ok: false, error: 'Account already exists.' };
    }

    const user: StoredUser = {
      id: crypto.randomUUID(),
      email,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    this.db.users.push(user);
    this.save();
    return { ok: true, user: { id: user.id, email: user.email } };
  }

  authenticateUser(emailRaw: string, password: string): { id: string; email: string } | null {
    const email = emailRaw.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email === email);
    if (!user) return null;
    if (!verifyPassword(password, user.passwordHash)) return null;
    return { id: user.id, email: user.email };
  }

  findUserById(userId: string): { id: string; email: string } | null {
    const user = this.db.users.find((u) => u.id === userId);
    return user ? { id: user.id, email: user.email } : null;
  }

  // --- Structured User State (strictly scoped by userId) ---

  getUserState(userId: string): UserStructuredState {
    const existing = this.db.states[userId];
    if (existing && existing.userId === userId) {
      return {
        ...existing,
        customTemplates: Array.isArray(existing.customTemplates) ? existing.customTemplates : [],
      };
    }
    return {
      userId,
      settings: {},
      workouts: [],
      customTemplates: [],
      jobFunnel: [],
      updatedAt: new Date().toISOString(),
    };
  }

  saveUserState(
    userId: string,
    patch: {
      settings?: Record<string, unknown>;
      workouts?: unknown[];
      customTemplates?: unknown[];
      jobFunnel?: JobFunnelItem[];
    }
  ): UserStructuredState {
    const current = this.getUserState(userId);
    // Strip any client-side API key before persisting to server state
    const cleanSettings = patch.settings ? { ...patch.settings } : current.settings;
    if ('aiApiKey' in cleanSettings) {
      delete cleanSettings.aiApiKey;
    }

    const next: UserStructuredState = {
      userId,
      settings: cleanSettings,
      workouts: Array.isArray(patch.workouts) ? patch.workouts.slice(0, 500) : current.workouts,
      customTemplates: Array.isArray(patch.customTemplates)
        ? patch.customTemplates.slice(0, 50)
        : current.customTemplates,
      jobFunnel: Array.isArray(patch.jobFunnel) ? patch.jobFunnel.slice(0, 200) : current.jobFunnel,
      updatedAt: new Date().toISOString(),
    };
    this.db.states[userId] = next;
    this.save();
    return next;
  }

  // --- Explicit AI Memory Items (strictly scoped by userId, zero cross-user retrieval) ---

  listMemory(userId: string): UserMemoryItem[] {
    const list = this.db.memories[userId] ?? [];
    return list.filter((item) => item.userId === userId);
  }

  addMemory(userId: string, category: MemoryCategory, rawContent: string): UserMemoryItem | null {
    const content = sanitizePlainText(rawContent, 300);
    if (!content) return null;
    const allowedCategories: MemoryCategory[] = ['preference', 'injury', 'goal', 'note'];
    const safeCategory = allowedCategories.includes(category) ? category : 'note';

    const list = this.listMemory(userId);
    if (list.length >= 100) {
      return null;
    }

    const now = new Date().toISOString();
    const item: UserMemoryItem = {
      id: crypto.randomUUID(),
      userId,
      category: safeCategory,
      content,
      createdAt: now,
      updatedAt: now,
    };
    this.db.memories[userId] = [item, ...list];
    this.save();
    return item;
  }

  updateMemory(
    userId: string,
    memoryId: string,
    patch: { category?: MemoryCategory; content?: string }
  ): UserMemoryItem | null {
    const list = this.listMemory(userId);
    let updated: UserMemoryItem | null = null;
    const next = list.map((item) => {
      if (item.id !== memoryId || item.userId !== userId) return item;
      const content =
        patch.content !== undefined ? sanitizePlainText(patch.content, 300) : item.content;
      if (!content) return item;
      updated = {
        ...item,
        category: patch.category ?? item.category,
        content,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });

    if (!updated) return null;
    this.db.memories[userId] = next;
    this.save();
    return updated;
  }

  deleteMemory(userId: string, memoryId: string): boolean {
    const list = this.listMemory(userId);
    const next = list.filter((item) => !(item.id === memoryId && item.userId === userId));
    if (next.length === list.length) return false;
    this.db.memories[userId] = next;
    this.save();
    return true;
  }

  clearMemory(userId: string): void {
    this.db.memories[userId] = [];
    this.save();
  }
}
