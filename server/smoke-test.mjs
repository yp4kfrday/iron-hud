import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18787;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iron-hud-test-'));

function startServer(extraEnv = {}) {
  return spawn(process.execPath, [path.resolve('dist-server/index.js')], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      API_PORT: String(PORT),
      DATA_DIR,
      AUTH_SECRET: 'test-secret-key-at-least-32-characters-long-1234',
      ALLOWED_ORIGINS: 'http://localhost:5173',
      ...extraEnv,
    },
    stdio: 'pipe',
  });
}

async function waitForHealth(timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not become healthy in time');
}

function extractCookie(res, expectSecure = true) {
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('HttpOnly'), 'Cookie must be HttpOnly');
  assert.ok(setCookie.includes('SameSite=Lax'), 'Cookie must be SameSite=Lax');
  if (expectSecure) {
    assert.ok(setCookie.includes('Secure'), 'Cookie must be Secure in production');
  }
  return setCookie.split(';')[0];
}

async function run() {
  let proc = startServer();
  try {
    await waitForHealth();

    // 1. Unauthenticated access -> 401
    const unauthState = await fetch(`${BASE}/api/state`);
    assert.equal(unauthState.status, 401, 'GET /api/state without cookie must return 401');

    const unauthMem = await fetch(`${BASE}/api/memory`);
    assert.equal(unauthMem.status, 401, 'GET /api/memory without cookie must return 401');

    // 2. Register User A (verification flag off by default)
    const regA = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'password1234' }),
    });
    assert.equal(regA.status, 201, 'Register User A should return 201');
    const cookieA = extractCookie(regA);
    const { user: userA } = await regA.json();

    // 3. Add memory for User A
    const addMem = await fetch(`${BASE}/api/memory`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: cookieA,
      },
      body: JSON.stringify({ category: 'injury', content: 'Protect right shoulder' }),
    });
    assert.equal(addMem.status, 201);
    const { item: memA } = await addMem.json();

    // 4. Logout & Restart server to verify atomic file persistence
    const logoutRes = await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173', Cookie: cookieA },
    });
    assert.equal(logoutRes.status, 200);

    proc.kill();
    await new Promise((r) => setTimeout(r, 250));
    proc = startServer();
    await waitForHealth();

    const loginA = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'password1234' }),
    });
    assert.equal(loginA.status, 200, 'Login after restart should succeed');
    const cookieA2 = extractCookie(loginA);

    const listA = await fetch(`${BASE}/api/memory`, { headers: { Cookie: cookieA2 } });
    const { items: itemsA } = await listA.json();
    assert.equal(itemsA.length, 1, 'User A memory must persist across server restarts');
    assert.equal(itemsA[0].id, memA.id);

    // 5. Register User B and verify strict cross-user isolation
    const regB = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'bob@example.com', password: 'password5678' }),
    });
    assert.equal(regB.status, 201);
    const cookieB = extractCookie(regB);

    const listB = await fetch(`${BASE}/api/memory`, { headers: { Cookie: cookieB } });
    const { items: itemsB } = await listB.json();
    assert.equal(itemsB.length, 0, 'User B must not see User A memory');

    const delCross = await fetch(`${BASE}/api/memory/${memA.id}`, {
      method: 'DELETE',
      headers: { Origin: 'http://localhost:5173', Cookie: cookieB },
    });
    assert.equal(delCross.status, 404, 'User B must not delete User A memory');

    const tamperState = await fetch(`${BASE}/api/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: cookieB,
      },
      body: JSON.stringify({ userId: userA.id, workouts: [] }),
    });
    assert.equal(tamperState.status, 403, 'Cross-user userId in body must return 403');

    // 6. SSRF URL rejection checks
    for (const badUrl of [
      'http://169.254.169.254/latest/meta-data',
      'http://127.0.0.1:11434/v1',
      'https://evil.example.com/v1',
    ]) {
      const ssrfRes = await fetch(`${BASE}/api/ai/proxy`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: cookieB,
        },
        body: JSON.stringify({ provider: 'ollama', baseUrl: badUrl, model: 'test', messages: [] }),
      });
      assert.equal(ssrfRes.status, 400, `SSRF URL must be rejected: ${badUrl}`);
    }

    // 7. Phase 2: 6-digit OTP email verification flow (REQUIRE_EMAIL_VERIFICATION=true in dev mode)
    proc.kill();
    await new Promise((r) => setTimeout(r, 250));

    let capturedOtp = null;
    proc = startServer({
      NODE_ENV: 'development',
      REQUIRE_EMAIL_VERIFICATION: 'true',
      RESEND_API_KEY: '',
      MAIL_FROM: '',
    });
    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      const m = text.match(/\[IRON_HUD_DEV_OTP\].*code=(\d{6})/);
      if (m) capturedOtp = m[1];
    });
    await waitForHealth();

    const regOtp = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com', password: 'password9999' }),
    });
    assert.equal(regOtp.status, 201);
    assert.equal(regOtp.headers.get('set-cookie'), null, 'Unverified register must NOT set session cookie');
    const regOtpBody = await regOtp.json();
    assert.equal(regOtpBody.requiresVerification, true);
    assert.ok(capturedOtp && /^\d{6}$/.test(capturedOtp), 'Dev OTP code should be logged to stdout');

    // Verify stored OTP is hashed, never plaintext in store.json
    const rawStore = fs.readFileSync(path.join(DATA_DIR, 'store.json'), 'utf8');
    assert.ok(!rawStore.includes(`"${capturedOtp}"`), 'Plaintext OTP must never be persisted');

    // Unverified login returns requiresVerification without cookie
    const loginUnverified = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com', password: 'password9999' }),
    });
    assert.equal(loginUnverified.status, 200);
    assert.equal(loginUnverified.headers.get('set-cookie'), null, 'Unverified login must NOT set session cookie');
    const loginUnverifiedBody = await loginUnverified.json();
    assert.equal(loginUnverifiedBody.requiresVerification, true);

    // Immediate resend hits 60s cooldown (429)
    const resendEarly = await fetch(`${BASE}/api/auth/resend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com' }),
    });
    assert.equal(resendEarly.status, 429, 'Immediate resend must return 429 cooldown');

    // 3 wrong OTP attempts trigger 2-minute (120s) lockout (HTTP 429)
    const badCode = capturedOtp === '000000' ? '111111' : '000000';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const wrongVerify = await fetch(`${BASE}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
        body: JSON.stringify({ email: 'carol@example.com', code: badCode }),
      });
      assert.equal(wrongVerify.status, 400, `Wrong OTP attempt ${attempt} must return 400`);
    }

    const thirdWrong = await fetch(`${BASE}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com', code: badCode }),
    });
    assert.equal(thirdWrong.status, 429, '3rd wrong OTP attempt must trigger 429 lockout');
    const lockBody = await thirdWrong.json();
    assert.ok(lockBody.retryAfterSec >= 110 && lockBody.retryAfterSec <= 120, 'Lockout should be ~120s');
    assert.ok(Number(thirdWrong.headers.get('retry-after')) >= 110);

    // Even the correct code is blocked during lockout
    const verifyDuringLock = await fetch(`${BASE}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com', code: capturedOtp }),
    });
    assert.equal(verifyDuringLock.status, 429, 'Valid OTP must be blocked during lockout');

    // Resend-code is also blocked during lockout
    const resendDuringLock = await fetch(`${BASE}/api/auth/resend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'carol@example.com' }),
    });
    assert.equal(resendDuringLock.status, 429, 'Resend must be blocked during lockout');
    const resendLockBody = await resendDuringLock.json();
    assert.equal(resendLockBody.locked, true);

    // Fresh user Dave verifies cleanly & tests anti-enumeration + X-Forwarded-For guard
    capturedOtp = null;
    const regDave = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com', password: 'password8888' }),
    });
    assert.equal(regDave.status, 201);
    assert.ok(capturedOtp && /^\d{6}$/.test(capturedOtp));

    const okVerify = await fetch(`${BASE}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com', code: capturedOtp }),
    });
    assert.equal(okVerify.status, 200, 'Valid OTP must verify email and return 200');
    const cookieDave = extractCookie(okVerify, false);

    const daveState = await fetch(`${BASE}/api/state`, { headers: { Cookie: cookieDave } });
    assert.equal(daveState.status, 200, 'Verified user must access /api/state');

    // Anti-enumeration: resend for already-verified user matches unknown email (both 200)
    const resendVerified = await fetch(`${BASE}/api/auth/resend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com' }),
    });
    const resendUnknown = await fetch(`${BASE}/api/auth/resend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'nobody@example.com' }),
    });
    assert.equal(resendVerified.status, 200);
    assert.equal(resendUnknown.status, 200);

    // X-Forwarded-For spoofing must NOT bypass authRateLimiter (15 req / 15m per socket IP)
    let hitRateLimit = false;
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${BASE}/api/auth/resend-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          'X-Forwarded-For': `203.0.113.${10 + i}`,
        },
        body: JSON.stringify({ email: 'nobody@example.com' }),
      });
      if (r.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    assert.ok(hitRateLimit, 'Spoofed X-Forwarded-For must not bypass auth rate limiter');

    // 8. Phase 3: Forgot Password / Reset Password flow (purpose isolation, lockout, credential swap)
    proc.kill();
    await new Promise((r) => setTimeout(r, 250));

    let capturedResetOtp = null;
    let capturedVerifyOtp = null;
    proc = startServer({
      NODE_ENV: 'development',
      REQUIRE_EMAIL_VERIFICATION: 'true',
      RESEND_API_KEY: '',
      MAIL_FROM: '',
    });
    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      const mVerify = text.match(/\[IRON_HUD_DEV_OTP\]\s+purpose=verify_email.*code=(\d{6})/);
      if (mVerify) capturedVerifyOtp = mVerify[1];
      const mReset = text.match(/\[IRON_HUD_DEV_OTP\]\s+purpose=password_reset.*code=(\d{6})/);
      if (mReset) capturedResetOtp = mReset[1];
    });
    await waitForHealth();

    // Generic 200 on unknown email (no enumeration)
    const forgotUnknown = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'ghost@example.com' }),
    });
    assert.equal(forgotUnknown.status, 200, 'Forgot password for unknown email must return 200');
    const forgotUnknownBody = await forgotUnknown.json();
    assert.equal(forgotUnknownBody.ok, true);

    // Register Eve (unverified) -> gets verify_email OTP
    capturedVerifyOtp = null;
    const regEve = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'eve@example.com', password: 'oldpassword1' }),
    });
    assert.equal(regEve.status, 201);
    assert.ok(capturedVerifyOtp && /^\d{6}$/.test(capturedVerifyOtp));

    // Registration OTP must NOT work for password reset (wrong purpose)
    const wrongPurposeReset = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        email: 'eve@example.com',
        code: capturedVerifyOtp,
        newPassword: 'newpassword1',
      }),
    });
    assert.equal(wrongPurposeReset.status, 400, 'verify_email OTP must be rejected for reset-password');

    // Request password reset for Eve -> gets separate password_reset OTP
    capturedResetOtp = null;
    const forgotEve = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'eve@example.com' }),
    });
    assert.equal(forgotEve.status, 200);
    assert.ok(capturedResetOtp && /^\d{6}$/.test(capturedResetOtp));

    // Reset OTP must NOT work for email verification (wrong purpose)
    if (capturedResetOtp !== capturedVerifyOtp) {
      const wrongPurposeVerify = await fetch(`${BASE}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
        body: JSON.stringify({ email: 'eve@example.com', code: capturedResetOtp }),
      });
      assert.equal(wrongPurposeVerify.status, 400, 'password_reset OTP must be rejected for verify-email');
    }

    // 3 wrong reset attempts -> 2-minute lockout (429)
    const badResetCode = capturedResetOtp === '111111' ? '222222' : '111111';
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
        body: JSON.stringify({
          email: 'eve@example.com',
          code: badResetCode,
          newPassword: 'newpassword1',
        }),
      });
      assert.equal(r.status, 400, 'Wrong reset OTP attempt 1-2 must return 400');
    }
    const thirdBadReset = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        email: 'eve@example.com',
        code: badResetCode,
        newPassword: 'newpassword1',
      }),
    });
    assert.equal(thirdBadReset.status, 429, '3rd wrong reset attempt must trigger 429 lockout');
    const resetLockBody = await thirdBadReset.json();
    assert.ok(resetLockBody.retryAfterSec >= 110 && resetLockBody.retryAfterSec <= 120);

    // Valid reset code blocked during lockout
    const lockedReset = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        email: 'eve@example.com',
        code: capturedResetOtp,
        newPassword: 'newpassword1',
      }),
    });
    assert.equal(lockedReset.status, 429, 'Valid reset OTP must be blocked during lockout');

    // Successful password reset for Dave
    capturedResetOtp = null;
    const forgotDave = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com' }),
    });
    assert.equal(forgotDave.status, 200);
    assert.ok(capturedResetOtp && /^\d{6}$/.test(capturedResetOtp));

    const resetDave = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        email: 'dave@example.com',
        code: capturedResetOtp,
        newPassword: 'newpassword9999',
      }),
    });
    assert.equal(resetDave.status, 200, 'Valid reset must succeed and return 200');
    extractCookie(resetDave, false);

    // Old password rejected, new password accepted
    const oldLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com', password: 'password8888' }),
    });
    assert.equal(oldLogin.status, 401, 'Old password must be rejected after reset');

    const newLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'dave@example.com', password: 'newpassword9999' }),
    });
    assert.equal(newLogin.status, 200, 'New password must work after reset');

    console.log('ALL SECURITY SMOKE TESTS PASSED');
  } finally {
    proc.kill();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
