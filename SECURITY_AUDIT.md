# Security Audit Checklist — IRON HUD

Concise security verification checklist for the optional Auth + Per-User Memory + Server AI Proxy layer (`server/` + `src/utils/sanitize.ts`).

## 1. Authentication & Authorization (AuthN / AuthZ)
- [x] **HttpOnly Session Cookies:** Signed HS256 JWTs stored in `HttpOnly; SameSite=Lax; Path=/` cookies (`Secure` enforced in production). Tokens are never stored in `localStorage` or readable by client JS.
- [x] **Password Hashing:** `crypto.scryptSync` with per-user 16-byte random salt and constant-time comparison (`crypto.timingSafeEqual`).
- [x] **Server-Side AuthZ on Every Endpoint:** `requireAuth(req)` verifies the cookie signature, expiration, and user existence on every `/api/state`, `/api/memory*`, and `/api/ai/proxy` route.
- [x] **Strict `userId` Isolation (No IDOR / Cross-User Retrieval):** `userId` is always derived from the verified JWT `sub` claim—never from request body or query params. Foreign `userId` in query/body is rejected with `403`; cross-user memory `PATCH`/`DELETE` returns `404`. Verified by `npm run test:security`.
- [x] **Atomic Locked Persistence:** `server/store.ts` persists accounts, state, and memory via exclusive `.lock` file + `fs.fsyncSync` + atomic `renameSync`, verified across server restarts by `npm run test:security`.
- [x] **CSRF Defense:** `SameSite=Lax` cookies + strict `Origin` allowlist verification on state-changing requests (`POST`/`PUT`/`PATCH`/`DELETE`).

## 2. XSS & Output Sanitization
- [x] **No `dangerouslySetInnerHTML`:** All UI views render text via React's default escaping.
- [x] **LLM & Markdown Sanitization:** `sanitizeDisplayText` and `sanitizeMarkdownLine` (`src/utils/sanitize.ts`) strip raw HTML tags, `javascript:` / `vbscript:` / `data:text/html` schemes, control characters, and Markdown image/link injection payloads before saving, rendering, or exporting to `.md`/Obsidian.
- [x] **Memory Input Sanitization:** Server (`sanitizePlainText`) and client sanitize all user memory items and enforce length/count caps (max 300 chars, max 100 items per user).

## 3. SSRF & Custom Base URL Allowlisting
- [x] **Strict URL Parser:** `validateLlmBaseUrl()` in `server/security.ts` rejects non-`http(s)` schemes and embedded `user:pass@` URL credentials.
- [x] **Cloud Metadata & Private Network Blocking:** Blocks `169.254.169.254`, `169.254.170.2`, `metadata.google.internal`, `0.0.0.0`, `.internal`/`.local`, RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), and IPv6 ULA/link-local ranges (`fc00::/7`, `fe80::/10`).
- [x] **Explicit Host & Port Allowlist + No Redirects:** External hosts must use `https:` and match `DEFAULT_ALLOWED_CLOUD_HOSTS` or `ALLOWED_LLM_HOSTS`. Local LLM access (`localhost`/`127.0.0.1` ports `11434`/`1234`) is **disabled by default in production** (`NODE_ENV=production`) unless `ALLOW_LOCAL_LLM=true`. `/api/ai/proxy` uses `redirect: 'manual'` and blocks 3xx redirects + enforces a 1 MB upstream response limit and 45s timeout. Verified by `npm run test:security`.

## 4. Secrets Handling & Logging Hygiene
- [x] **Server-Side Provider Keys:** Cloud provider keys (`AI_CLOUD_API_KEY`) live strictly in server environment variables and are never bundled into `dist/` or `VITE_*` variables.
- [x] **No Client Key Persistence on Server:** `syncUserState` and `store.saveUserState` strip `aiApiKey` before persisting user settings.
- [x] **Production Secret Enforcement:** `AUTH_SECRET` (>= 32 chars) is mandatory when `NODE_ENV=production`.
- [x] **PII & Secret Redaction in Logs:** `safeLog()` automatically redacts sensitive keys (`password`, `token`, `cookie`, `secret`, `apiKey`), Bearer/sk- tokens, and masks email addresses (`u***@domain.com`).
- [x] **Rate Limiting & Strict CORS:** Sliding-window IP rate limits (`15 req / 15m` on `/api/auth/*`, `120 req / 1m` on general API), strict `ALLOWED_ORIGINS` CORS allowlist (never `*` with credentials), 512 KB max body limit, and `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `CSP: default-src 'none'`.

## 5. Dependency & Operational Checks
- [x] **Automated Security Smoke Tests:** `npm run test:security` (`server/smoke-test.mjs`) verifies unauthenticated `401`, register/login/logout with `HttpOnly; SameSite=Lax; Secure` cookies, persistence across server restart, cross-user `403`/`404` isolation, and SSRF URL rejection (`169.254.169.254`, `127.0.0.1` in prod, non-allowlisted hosts).
- [ ] **Before Production Deploy:**
  - Run `npm audit` and pin lockfile (`npm ci`).
  - Set `NODE_ENV=production`, `AUTH_SECRET` (random 32+ bytes), `ALLOWED_ORIGINS`, and `AI_CLOUD_API_KEY` via secret manager.
  - Place behind TLS termination (HTTPS) so `Secure` cookies are enforced end-to-end.
  - Replace JSON file store (`server/.data/store.json`) with PostgreSQL/SQLite + encrypted backups for multi-instance deployments.
