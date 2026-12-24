import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  hashOtpCode,
  hashPassword,
  type OtpPurpose,
  sanitizePlainText,
  verifyOtpHash,
  verifyPassword,
} from './security.js';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  emailVerified?: boolean;
  createdAt: string;
}

export interface PendingVerification {
  email: string;
  purpose?: OtpPurpose;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  lastSentAt: string;
  lockedUntil?: string;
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
  verifications: Record<string, PendingVerification>; // keyed by normalized email
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'server', '.data'));
const DB_FILE = path.join(DATA_DIR, 'store.json');

function createEmptyDb(): PersistedDb {
  return { version: 1, users: [], states: {}, memories: {}, verifications: {} };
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
        verifications:
          parsed.verifications && typeof parsed.verifications === 'object'
            ? parsed.verifications
            : {},
      };
    } catch {
      return createEmptyDb();
    }
  }

  private sleepSync(ms: number): void {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
  }

  private save(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const lockFile = `${DB_FILE}.lock`;
    let lockFd: number | null = null;

    // Acquire exclusive lockfile with short waits between retries (and stale-lock recovery > 5s)
    for (let attempt = 0; attempt < 40; attempt++) {
      try {
        lockFd = fs.openSync(lockFile, 'wx');
        break;
      } catch {
        try {
          const stat = fs.statSync(lockFile);
          if (Date.now() - stat.mtimeMs > 5000) {
            fs.unlinkSync(lockFile);
            continue;
          }
        } catch {
          // lock already released
          continue;
        }
        this.sleepSync(25);
      }
    }

    if (lockFd === null) {
      throw new Error('STORAGE_LOCK_BUSY');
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
      try {
        fs.closeSync(lockFd);
        fs.unlinkSync(lockFile);
      } catch {
        // ignore cleanup error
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
      emailVerified: false,
      createdAt: new Date().toISOString(),
    };
    this.db.users.push(user);
    this.save();
    return { ok: true, user: { id: user.id, email: user.email } };
  }

  authenticateUser(
    emailRaw: string,
    password: string
  ): { id: string; email: string; emailVerified: boolean } | null {
    const email = emailRaw.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email === email);
    if (!user) return null;
    if (!verifyPassword(password, user.passwordHash)) return null;
    // Legacy users without emailVerified field are treated as verified
    return { id: user.id, email: user.email, emailVerified: user.emailVerified !== false };
  }

  findUserByEmail(emailRaw: string): { id: string; email: string; emailVerified: boolean } | null {
    const email = emailRaw.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email === email);
    if (!user) return null;
    return { id: user.id, email: user.email, emailVerified: user.emailVerified !== false };
  }

  findUserById(userId: string): { id: string; email: string } | null {
    const user = this.db.users.find((u) => u.id === userId);
    return user ? { id: user.id, email: user.email } : null;
  }

  // --- Email OTP Verification & Password Reset (purpose-scoped, HMAC-hashed, 10m TTL, max 3 attempts -> 2m lockout, 60s resend cooldown) ---

  private verificationKey(emailRaw: string, purpose: OtpPurpose): string {
    return `${purpose}:${emailRaw.trim().toLowerCase()}`;
  }

  private getPendingRecord(
    emailRaw: string,
    purpose: OtpPurpose
  ): { key: string; record: PendingVerification } | null {
    const email = emailRaw.trim().toLowerCase();
    const scopedKey = this.verificationKey(email, purpose);
    const scoped = this.db.verifications[scopedKey];
    if (scoped && (scoped.purpose ?? 'verify_email') === purpose) {
      return { key: scopedKey, record: scoped };
    }
    // Backward compatibility with legacy unprefixed verify_email records
    if (purpose === 'verify_email') {
      const legacy = this.db.verifications[email];
      if (legacy && (legacy.purpose ?? 'verify_email') === 'verify_email') {
        return { key: email, record: legacy };
      }
    }
    return null;
  }

  private pruneExpiredVerifications(nowMs: number): void {
    for (const [key, record] of Object.entries(this.db.verifications)) {
      const expMs = Date.parse(record.expiresAt);
      const lockMs = record.lockedUntil ? Date.parse(record.lockedUntil) : 0;
      if (nowMs > expMs && nowMs > lockMs) {
        delete this.db.verifications[key];
      }
    }
  }

  getVerificationLockoutSec(emailRaw: string, purpose: OtpPurpose = 'verify_email'): number {
    const found = this.getPendingRecord(emailRaw, purpose);
    if (!found?.record.lockedUntil) return 0;
    const remainingMs = Date.parse(found.record.lockedUntil) - Date.now();
    return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
  }

  getVerificationCooldownSec(emailRaw: string, purpose: OtpPurpose = 'verify_email'): number {
    const lockoutSec = this.getVerificationLockoutSec(emailRaw, purpose);
    if (lockoutSec > 0) return lockoutSec;
    const found = this.getPendingRecord(emailRaw, purpose);
    if (!found) return 0;
    const elapsedMs = Date.now() - Date.parse(found.record.lastSentAt);
    const remainingMs = 60_000 - elapsedMs;
    return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
  }

  createPendingVerification(
    emailRaw: string,
    code: string,
    purpose: OtpPurpose = 'verify_email'
  ): { ok: true; cooldownSec: number } | { ok: false; retryAfterSec: number; locked: boolean } {
    const email = emailRaw.trim().toLowerCase();
    const now = Date.now();
    const lockoutSec = this.getVerificationLockoutSec(email, purpose);
    if (lockoutSec > 0) {
      return { ok: false, retryAfterSec: lockoutSec, locked: true };
    }

    const retryAfterSec = this.getVerificationCooldownSec(email, purpose);
    if (retryAfterSec > 0) {
      return { ok: false, retryAfterSec, locked: false };
    }

    this.pruneExpiredVerifications(now);
    const key = this.verificationKey(email, purpose);
    this.db.verifications[key] = {
      email,
      purpose,
      codeHash: hashOtpCode(email, code, purpose),
      expiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
      attempts: 0,
      lastSentAt: new Date(now).toISOString(),
    };
    this.save();
    return { ok: true, cooldownSec: 60 };
  }

  private consumeOtpCode(
    emailRaw: string,
    rawCode: string,
    purpose: OtpPurpose,
    onVerified?: (user: StoredUser) => void
  ):
    | { ok: true; user: { id: string; email: string } }
    | { ok: false; error: string; status: number; retryAfterSec?: number } {
    const email = emailRaw.trim().toLowerCase();
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: 'Enter a valid 6-digit code.', status: 400 };
    }

    const user = this.db.users.find((u) => u.email === email);
    const found = this.getPendingRecord(email, purpose);
    if (!user || !found) {
      return { ok: false, error: 'Verification code is invalid or expired.', status: 400 };
    }

    const { key, record: pending } = found;
    const now = Date.now();
    if (pending.lockedUntil) {
      const lockRemainingMs = Date.parse(pending.lockedUntil) - now;
      if (lockRemainingMs > 0) {
        const retryAfterSec = Math.ceil(lockRemainingMs / 1000);
        return {
          ok: false,
          error: `Too many wrong attempts. Try again in ${retryAfterSec}s.`,
          status: 429,
          retryAfterSec,
        };
      }
      // Lockout expired: clear exhausted record so user must request a fresh code
      delete this.db.verifications[key];
      this.save();
      return {
        ok: false,
        error: 'Previous code locked out and cleared. Request a new code.',
        status: 400,
      };
    }

    if (now > Date.parse(pending.expiresAt)) {
      delete this.db.verifications[key];
      this.save();
      return { ok: false, error: 'Verification code expired. Request a new code.', status: 400 };
    }

    if (!verifyOtpHash(email, code, pending.codeHash, purpose)) {
      pending.attempts += 1;
      if (pending.attempts >= 3) {
        const lockSec = 120;
        pending.lockedUntil = new Date(now + lockSec * 1000).toISOString();
        this.save();
        return {
          ok: false,
          error: `Too many wrong attempts. Locked for ${lockSec}s.`,
          status: 429,
          retryAfterSec: lockSec,
        };
      }
      this.save();
      return { ok: false, error: 'Invalid verification code.', status: 400 };
    }

    user.emailVerified = true;
    onVerified?.(user);
    delete this.db.verifications[key];
    this.save();
    return { ok: true, user: { id: user.id, email: user.email } };
  }

  verifyPendingCode(
    emailRaw: string,
    rawCode: string
  ):
    | { ok: true; user: { id: string; email: string } }
    | { ok: false; error: string; status: number; retryAfterSec?: number } {
    return this.consumeOtpCode(emailRaw, rawCode, 'verify_email');
  }

  resetPasswordWithCode(
    emailRaw: string,
    rawCode: string,
    newPassword: string
  ):
    | { ok: true; user: { id: string; email: string } }
    | { ok: false; error: string; status: number; retryAfterSec?: number } {
    if (newPassword.length < 8 || newPassword.length > 128) {
      return { ok: false, error: 'Password must be 8–128 characters.', status: 400 };
    }
    return this.consumeOtpCode(emailRaw, rawCode, 'password_reset', (user) => {
      user.passwordHash = hashPassword(newPassword);
    });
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
