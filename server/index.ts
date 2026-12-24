import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import {
  clearSessionCookie,
  generateOtpCode,
  isEmailDeliveryConfigured,
  isEmailVerificationRequired,
  parseCookies,
  RateLimiter,
  safeLog,
  sendVerificationEmail,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  signSessionJwt,
  validateLlmBaseUrl,
  verifySessionJwt,
} from './security.js';
import { type MemoryCategory, UserStore } from './store.js';

const PORT = Number(process.env.API_PORT || 8787);
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

const store = new UserStore();
const authRateLimiter = new RateLimiter(15, 15 * 60 * 1000); // 15 req / 15 min per IP
const apiRateLimiter = new RateLimiter(120, 60 * 1000); // 120 req / min per IP
const MAX_BODY_BYTES = 1024 * 512; // 512 KB

function getClientIp(req: IncomingMessage): string {
  // Only trust X-Forwarded-For when explicitly running behind a trusted reverse proxy
  if (process.env.TRUST_PROXY === 'true') {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress || 'unknown';
}

function applySecurityHeaders(req: IncomingMessage, res: ServerResponse): boolean {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Cache-Control', 'no-store');

  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
  }
  return true;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }

  if (total === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_JSON');
  }
  return parsed as Record<string, unknown>;
}

function requireAuth(req: IncomingMessage): { id: string; email: string } | null {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  const payload = verifySessionJwt(token);
  if (!payload) return null;
  return store.findUserById(payload.sub);
}

function isStateChanging(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
}

const server = http.createServer(async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;
  const ip = getClientIp(req);

  const corsAllowed = applySecurityHeaders(req, res);
  if (!corsAllowed) {
    safeLog('warn', 'cors_rejected', { ip, origin: req.headers.origin, path: pathname });
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  // CSRF defense-in-depth on state-changing requests
  if (isStateChanging(method)) {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return sendJson(res, 403, { error: 'CSRF origin check failed.' });
    }
  }

  // Rate limiting
  const isAuthPath = pathname.startsWith('/api/auth/');
  const limit = isAuthPath ? authRateLimiter.check(ip) : apiRateLimiter.check(ip);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    safeLog('warn', 'rate_limit_exceeded', { ip, path: pathname });
    return sendJson(res, 429, { error: 'Too many requests. Please try again later.' });
  }

  try {
    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        serverCloudAiConfigured: Boolean(process.env.AI_CLOUD_API_KEY?.trim()),
      });
    }

    // --- AUTH ENDPOINTS ---

    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const result = store.registerUser(email, password);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      if (isEmailVerificationRequired()) {
        const code = generateOtpCode();
        const pending = store.createPendingVerification(result.user.email, code);
        const delivery = await sendVerificationEmail(result.user.email, code);
        if (!delivery.ok) {
          return sendJson(res, 503, { error: delivery.error });
        }
        safeLog('info', 'user_registered_pending_verification', {
          userId: result.user.id,
          email: result.user.email,
        });
        return sendJson(res, 201, {
          requiresVerification: true,
          email: result.user.email,
          cooldownSec: pending.ok ? pending.cooldownSec : pending.retryAfterSec,
        });
      }

      const token = signSessionJwt(result.user.id, result.user.email);
      setSessionCookie(res, token);
      safeLog('info', 'user_registered', { userId: result.user.id, email: result.user.email });
      return sendJson(res, 201, { user: result.user });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const user = store.authenticateUser(email, password);
      if (!user) {
        safeLog('warn', 'login_failed', { ip, email });
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      if (isEmailVerificationRequired() && !user.emailVerified) {
        const lockoutSec = store.getVerificationLockoutSec(user.email);
        if (lockoutSec > 0) {
          return sendJson(res, 200, {
            requiresVerification: true,
            email: user.email,
            cooldownSec: lockoutSec,
            lockedSec: lockoutSec,
          });
        }

        let cooldownSec = store.getVerificationCooldownSec(user.email);
        if (cooldownSec === 0) {
          const code = generateOtpCode();
          const pending = store.createPendingVerification(user.email, code);
          if (pending.ok) {
            const delivery = await sendVerificationEmail(user.email, code);
            if (!delivery.ok) {
              return sendJson(res, 503, { error: delivery.error });
            }
            cooldownSec = pending.cooldownSec;
          } else {
            cooldownSec = pending.retryAfterSec;
          }
        }
        return sendJson(res, 200, {
          requiresVerification: true,
          email: user.email,
          cooldownSec,
        });
      }

      const token = signSessionJwt(user.id, user.email);
      setSessionCookie(res, token);
      safeLog('info', 'user_logged_in', { userId: user.id });
      return sendJson(res, 200, { user: { id: user.id, email: user.email } });
    }

    if (method === 'POST' && pathname === '/api/auth/verify-email') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email : '';
      const code = typeof body.code === 'string' ? body.code : '';
      const verified = store.verifyPendingCode(email, code);
      if (!verified.ok) {
        safeLog('warn', 'email_verify_failed', { ip, email, status: verified.status });
        if (verified.retryAfterSec) {
          res.setHeader('Retry-After', String(verified.retryAfterSec));
        }
        return sendJson(res, verified.status, {
          error: verified.error,
          ...(verified.retryAfterSec ? { retryAfterSec: verified.retryAfterSec } : {}),
        });
      }
      const token = signSessionJwt(verified.user.id, verified.user.email);
      setSessionCookie(res, token);
      safeLog('info', 'email_verified', { userId: verified.user.id });
      return sendJson(res, 200, { user: verified.user });
    }

    if (method === 'POST' && pathname === '/api/auth/resend-code') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email) {
        return sendJson(res, 400, { error: 'Email is required.' });
      }
      const user = store.findUserByEmail(email);
      if (!user || user.emailVerified) {
        // Generic 200 response to avoid email enumeration for unknown or already-verified addresses
        return sendJson(res, 200, { ok: true, cooldownSec: 60 });
      }

      const code = generateOtpCode();
      const pending = store.createPendingVerification(email, code);
      if (!pending.ok) {
        res.setHeader('Retry-After', String(pending.retryAfterSec));
        return sendJson(res, 429, {
          error: pending.locked
            ? `Verification locked. Wait ${pending.retryAfterSec}s before requesting a new code.`
            : `Please wait ${pending.retryAfterSec}s before resending.`,
          retryAfterSec: pending.retryAfterSec,
          locked: pending.locked,
        });
      }

      const delivery = await sendVerificationEmail(email, code);
      if (!delivery.ok) {
        return sendJson(res, 503, { error: delivery.error });
      }
      safeLog('info', 'verification_code_resent', { userId: user.id });
      return sendJson(res, 200, { ok: true, cooldownSec: pending.cooldownSec });
    }

    if (method === 'POST' && pathname === '/api/auth/forgot-password') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email) {
        return sendJson(res, 400, { error: 'Email is required.' });
      }
      if (!isEmailDeliveryConfigured()) {
        return sendJson(res, 503, {
          error: 'Password reset email service is not configured.',
        });
      }

      const user = store.findUserByEmail(email);
      if (user) {
        const code = generateOtpCode();
        const pending = store.createPendingVerification(email, code, 'password_reset');
        if (pending.ok) {
          const delivery = await sendVerificationEmail(email, code, 'password_reset');
          if (delivery.ok) {
            safeLog('info', 'password_reset_code_sent', { userId: user.id });
          } else {
            safeLog('error', 'password_reset_delivery_failed', { userId: user.id });
          }
        }
      }

      // Always return generic 200 to prevent account enumeration
      return sendJson(res, 200, { ok: true, cooldownSec: 60 });
    }

    if (method === 'POST' && pathname === '/api/auth/reset-password') {
      const body = await readJsonBody(req);
      const email = typeof body.email === 'string' ? body.email : '';
      const code = typeof body.code === 'string' ? body.code : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const result = store.resetPasswordWithCode(email, code, newPassword);
      if (!result.ok) {
        safeLog('warn', 'password_reset_failed', { ip, email, status: result.status });
        if (result.retryAfterSec) {
          res.setHeader('Retry-After', String(result.retryAfterSec));
        }
        return sendJson(res, result.status, {
          error: result.error,
          ...(result.retryAfterSec ? { retryAfterSec: result.retryAfterSec } : {}),
        });
      }
      const token = signSessionJwt(result.user.id, result.user.email);
      setSessionCookie(res, token);
      safeLog('info', 'password_reset_completed', { userId: result.user.id });
      return sendJson(res, 200, { user: result.user });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      clearSessionCookie(res);
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = requireAuth(req);
      if (!user) return sendJson(res, 200, { user: null });
      return sendJson(res, 200, { user });
    }

    // --- PROTECTED ROUTES (require verified HttpOnly session cookie) ---

    const authUser = requireAuth(req);
    if (!authUser) {
      return sendJson(res, 401, { error: 'Authentication required.' });
    }

    // 1. Structured User State (settings, workouts, jobFunnel) — strictly scoped to authUser.id
    const queryUserId = url.searchParams.get('userId');
    if (queryUserId && queryUserId !== authUser.id) {
      return sendJson(res, 403, { error: 'Forbidden: cross-user access denied.' });
    }

    if (method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, store.getUserState(authUser.id));
    }

    if (method === 'PUT' && pathname === '/api/state') {
      const body = await readJsonBody(req);
      if (typeof body.userId === 'string' && body.userId !== authUser.id) {
        return sendJson(res, 403, { error: 'Forbidden: cross-user write denied.' });
      }
      const saved = store.saveUserState(authUser.id, {
        settings:
          body.settings && typeof body.settings === 'object'
            ? (body.settings as Record<string, unknown>)
            : undefined,
        workouts: Array.isArray(body.workouts) ? body.workouts : undefined,
        customTemplates: Array.isArray(body.customTemplates) ? body.customTemplates : undefined,
        jobFunnel: Array.isArray(body.jobFunnel) ? (body.jobFunnel as never) : undefined,
      });
      return sendJson(res, 200, saved);
    }

    // 2. Explicit AI Memory Items — strictly scoped to authUser.id (zero cross-user retrieval)
    if (method === 'GET' && pathname === '/api/memory') {
      return sendJson(res, 200, { items: store.listMemory(authUser.id) });
    }

    if (method === 'GET' && pathname === '/api/memory/export') {
      const items = store.listMemory(authUser.id);
      return sendJson(res, 200, {
        exportedAt: new Date().toISOString(),
        userId: authUser.id,
        items,
      });
    }

    if (method === 'POST' && pathname === '/api/memory') {
      const body = await readJsonBody(req);
      const category = (typeof body.category === 'string' ? body.category : 'note') as MemoryCategory;
      const content = typeof body.content === 'string' ? body.content : '';
      const created = store.addMemory(authUser.id, category, content);
      if (!created) {
        return sendJson(res, 400, { error: 'Invalid memory item or limit reached (max 100).' });
      }
      return sendJson(res, 201, { item: created });
    }

    if (method === 'DELETE' && pathname === '/api/memory') {
      store.clearMemory(authUser.id);
      return sendJson(res, 200, { ok: true });
    }

    const memoryMatch = pathname.match(/^\/api\/memory\/([a-zA-Z0-9-]+)$/);
    if (memoryMatch) {
      const memoryId = memoryMatch[1];
      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        const updated = store.updateMemory(authUser.id, memoryId, {
          category: typeof body.category === 'string' ? (body.category as MemoryCategory) : undefined,
          content: typeof body.content === 'string' ? body.content : undefined,
        });
        if (!updated) return sendJson(res, 404, { error: 'Memory item not found.' });
        return sendJson(res, 200, { item: updated });
      }
      if (method === 'DELETE') {
        const removed = store.deleteMemory(authUser.id, memoryId);
        if (!removed) return sendJson(res, 404, { error: 'Memory item not found.' });
        return sendJson(res, 200, { ok: true });
      }
    }

    // 3. Server-side LLM Proxy (keeps provider API keys strictly server-side + SSRF allowlist)
    if (method === 'POST' && pathname === '/api/ai/proxy') {
      const body = await readJsonBody(req);
      const provider = typeof body.provider === 'string' ? body.provider : 'cloud';
      const rawBaseUrl =
        provider === 'cloud'
          ? process.env.AI_CLOUD_BASE_URL || (typeof body.baseUrl === 'string' ? body.baseUrl : 'https://api.openai.com/v1')
          : typeof body.baseUrl === 'string'
            ? body.baseUrl
            : '';

      const check = validateLlmBaseUrl(rawBaseUrl);
      if (!check.ok) {
        safeLog('warn', 'ssrf_blocked', { userId: authUser.id, reason: check.reason });
        return sendJson(res, 400, { error: check.reason });
      }

      const serverKey =
        provider === 'cloud' ? (process.env.AI_CLOUD_API_KEY || '').trim() : 'local';
      if (provider === 'cloud' && !serverKey) {
        return sendJson(res, 503, {
          error: 'Server cloud AI key (AI_CLOUD_API_KEY) is not configured.',
        });
      }

      const model =
        provider === 'cloud'
          ? process.env.AI_CLOUD_MODEL || (typeof body.model === 'string' ? body.model : 'gpt-4o-mini')
          : typeof body.model === 'string'
            ? body.model
            : 'qwen3.5:4b';

      const messages = Array.isArray(body.messages) ? body.messages : [];
      const baseClean = check.url.toString().replace(/\/+$/, '');
      const endpoint =
        provider === 'ollama'
          ? `${check.url.origin}/api/chat`
          : baseClean.endsWith('/chat/completions')
            ? baseClean
            : `${baseClean}/chat/completions`;

      const upstreamBody =
        provider === 'ollama'
          ? {
              model,
              messages,
              stream: false,
              think: false,
              options: { temperature: 0.35, num_predict: 900 },
            }
          : {
              model,
              temperature: 0.35,
              max_tokens: 900,
              messages,
            };

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(provider === 'ollama' ? {} : { Authorization: `Bearer ${serverKey}` }),
        },
        body: JSON.stringify(upstreamBody),
        redirect: 'manual',
        signal: AbortSignal.timeout(45000),
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        safeLog('warn', 'ssrf_redirect_blocked', { userId: authUser.id, status: upstream.status });
        return sendJson(res, 502, { error: 'Upstream redirects are blocked by SSRF policy.' });
      }

      if (!upstream.ok) {
        return sendJson(res, 502, { error: `Upstream LLM error (${upstream.status}).` });
      }

      const rawText = await upstream.text();
      if (rawText.length > 1024 * 1024) {
        return sendJson(res, 502, { error: 'Upstream response exceeded size limit.' });
      }
      const data = JSON.parse(rawText);
      return sendJson(res, 200, data);
    }

    return sendJson(res, 404, { error: 'Not found.' });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: 'Payload too large.' });
    if (code === 'INVALID_JSON') return sendJson(res, 400, { error: 'Invalid JSON body.' });
    if (code === 'STORAGE_LOCK_BUSY') return sendJson(res, 503, { error: 'Storage busy, please retry.' });
    safeLog('error', 'unhandled_api_error', { path: pathname, error: code });
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  safeLog('info', 'server_started', { port: PORT });
});
