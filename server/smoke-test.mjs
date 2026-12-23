import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18787;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iron-hud-test-'));

function startServer() {
  return spawn(process.execPath, [path.resolve('dist-server/index.js')], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      API_PORT: String(PORT),
      DATA_DIR,
      AUTH_SECRET: 'test-secret-key-at-least-32-characters-long-1234',
      ALLOWED_ORIGINS: 'http://localhost:5173',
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

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('HttpOnly'), 'Cookie must be HttpOnly');
  assert.ok(setCookie.includes('SameSite=Lax'), 'Cookie must be SameSite=Lax');
  assert.ok(setCookie.includes('Secure'), 'Cookie must be Secure in production');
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

    // 2. Register User A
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

    // 4. Logout & Login again
    const logoutRes = await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173', Cookie: cookieA },
    });
    assert.equal(logoutRes.status, 200);

    // 5. Restart server to verify atomic file persistence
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

    // 6. Register User B and verify strict cross-user isolation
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

    // 7. SSRF URL rejection checks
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
