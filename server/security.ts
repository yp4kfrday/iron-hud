import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral fallback secret for dev; production MUST set AUTH_SECRET env var
const AUTH_SECRET = (() => {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) return envSecret;
  if (IS_PROD) {
    throw new Error('AUTH_SECRET (>= 32 chars) must be set in production.');
  }
  return crypto.randomBytes(32).toString('hex');
})();

export const SESSION_COOKIE_NAME = 'iron_hud_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

export interface AuthTokenPayload {
  sub: string; // userId
  email: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionJwt(userId: string, email: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AuthTokenPayload = {
    sub: userId,
    email,
    iat: now,
    exp: now + SESSION_TTL_SEC,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(sig)}`;
}

export function verifySessionJwt(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${body}`).digest()
  );

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type OtpPurpose = 'verify_email' | 'password_reset';

export function isEmailVerificationRequired(): boolean {
  return process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
}

export function isEmailDeliveryConfigured(): boolean {
  if (!IS_PROD) return true;
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim());
}

export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtpCode(
  email: string,
  code: string,
  purpose: OtpPurpose = 'verify_email'
): string {
  return crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`otp:${purpose}:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpHash(
  email: string,
  code: string,
  expectedHash: string,
  purpose: OtpPurpose = 'verify_email'
): boolean {
  const actualHex = hashOtpCode(email, code, purpose);
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function sendVerificationEmail(
  email: string,
  code: string,
  purpose: OtpPurpose = 'verify_email'
): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = process.env.MAIL_FROM?.trim();

  if (apiKey && mailFrom) {
    const isReset = purpose === 'password_reset';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [email],
          subject: isReset ? 'IRON HUD — Сброс пароля' : 'IRON HUD — Код подтверждения',
          text: isReset
            ? `Ваш код для сброса пароля в IRON HUD: ${code}\nКод действует 10 минут. Если вы не запрашивали сброс, просто проигнорируйте это письмо.`
            : `Ваш код подтверждения IRON HUD: ${code}\nКод действует 10 минут.`,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        safeLog('error', 'resend_delivery_failed', { status: res.status, email, purpose });
        return { ok: false, error: 'Failed to deliver verification email.' };
      }
      return { ok: true };
    } catch {
      safeLog('error', 'resend_network_error', { email, purpose });
      return { ok: false, error: 'Failed to reach email delivery service.' };
    }
  }

  if (!IS_PROD) {
    // Dev-only stdout delivery for local testing when RESEND_API_KEY is unset
    console.log(`[IRON_HUD_DEV_OTP] purpose=${purpose} email=${redactString(email)} code=${code}`);
    return { ok: true };
  }

  safeLog('error', 'email_verification_unconfigured', { email, purpose });
  return {
    ok: false,
    error: 'Email verification is enabled, but RESEND_API_KEY / MAIL_FROM are not configured.',
  };
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function setSessionCookie(res: ServerResponse, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (IS_PROD) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: ServerResponse): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (IS_PROD) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// --- Redacted structured logging (never leak PII, cookies, tokens, or API keys) ---

const SENSITIVE_KEY_RE = /(pass|secret|token|key|auth|cookie|session)/i;
const EMAIL_RE = /([a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]*)(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const SECRET_VALUE_RE = /(Bearer\s+[A-Za-z0-9._~+/=-]+|sk-[A-Za-z0-9_-]{12,})/gi;

export function redactString(input: string): string {
  return input
    .replace(SECRET_VALUE_RE, '[REDACTED_SECRET]')
    .replace(EMAIL_RE, '$1***$3');
}

export function redactForLog(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (typeof value === 'string') return redactString(value);
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactForLog(v, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactForLog(v, depth + 1);
  }
  return out;
}

export function safeLog(level: 'info' | 'warn' | 'error', event: string, meta?: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (redactForLog(meta) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

// --- Sliding-window in-memory rate limiter ---

interface Bucket {
  timestamps: number[];
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSec };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    // Opportunistic cleanup to avoid unbounded map growth
    if (this.buckets.size > 5000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.timestamps.every((t) => t <= cutoff)) this.buckets.delete(k);
      }
    }

    return { allowed: true, retryAfterSec: 0 };
  }
}

// --- Strict SSRF / URL Allowlisting for custom LLM Base URLs ---

const DEFAULT_ALLOWED_CLOUD_HOSTS = new Set([
  'api.openai.com',
  'api.groq.com',
  'openrouter.ai',
  'api.together.xyz',
  'generativelanguage.googleapis.com',
]);

const LOCAL_LLM_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isPrivateOrMetadataHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === '169.254.170.2' ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0' ||
    host.endsWith('.internal') ||
    host.endsWith('.local')
  ) {
    return true;
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
    return true;
  }
  if (/^169\.254\./.test(host) || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }
  return false;
}

export function validateLlmBaseUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Only http/https protocols are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const extraAllowed = new Set(
    (process.env.ALLOWED_LLM_HOSTS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const allowLocal =
    process.env.ALLOW_LOCAL_LLM === 'true' ||
    (process.env.ALLOW_LOCAL_LLM !== 'false' && process.env.NODE_ENV !== 'production');

  if (LOCAL_LLM_HOSTS.has(host)) {
    if (!allowLocal) {
      return { ok: false, reason: 'Local LLM hosts are disabled by server policy.' };
    }
    const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
    if (port !== '11434' && port !== '1234') {
      return { ok: false, reason: 'Local LLM port must be 11434 (Ollama) or 1234 (LM Studio).' };
    }
    return { ok: true, url: parsed };
  }

  if (isPrivateOrMetadataHost(host)) {
    return { ok: false, reason: 'Private or metadata network hosts are blocked (SSRF guard).' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'External LLM endpoints must use HTTPS.' };
  }

  if (!DEFAULT_ALLOWED_CLOUD_HOSTS.has(host) && !extraAllowed.has(host)) {
    return {
      ok: false,
      reason: `Host "${host}" is not in the server LLM allowlist (set ALLOWED_LLM_HOSTS to permit).`,
    };
  }

  return { ok: true, url: parsed };
}

// --- Output / text sanitization for stored memory items ---

export function sanitizePlainText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
