# IRON HUD — Tactical RPG Workout Tracker (PWA)

A dark/light HUD strength-training tracker with a local guest mode and an optional Node/TypeScript backend layer (auth, explicit AI memory, and SSRF-hardened proxying). Built for fast set logging, rest timers, XP/rank progression, progression analysis, and Obsidian / Markdown export.

## Features

- **Tactical Workout HUD:** quick-start presets (_Push / Pull / Legs / Bodyweight_) or empty sessions, plus header reset/cancel with confirmation.
- **In-Set Progression:** previous weights and reps displayed next to exercises.
- **Feedback & Rest Timer:** Web Audio API cues, haptics, segmented XP bar, floating `+XP`, and configurable rest timers.
- **Session Analysis (2 modes):**
  - **AI mode:** local providers (Ollama / LM Studio) and a server-side `/api/ai/proxy` endpoint with explicit user memory context.
  - **Local mode:** deterministic TypeScript analyzer for tonnage delta, volume, plateau detection, and next-session cues.
- **Export & Sync:** copy Markdown, download `.md`/`.txt`, `obsidian://new` URI export, JSON backup/restore, guest mode (`localStorage`), and accounts with `HttpOnly` JWT sessions.
- **Theme & Localization:** dark and light themes (CSS variables + synchronous `index.html` FOUC guard), plus `RU/EN` UI switching.

## Stack & Architecture

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Lucide Icons, PWA (`manifest.webmanifest`, `public/sw.js`).
- **Backend (`server/`):** Node/TS API (`index.ts`, `security.ts`, `store.ts`, `smoke-test.mjs`) — `HttpOnly` JWT auth, `scryptSync` password hashing, atomic persistence in `server/.data` with `.lock` coordination, `/api/ai/proxy` with host allowlist, 3xx redirect blocking, and output sanitization.
- **Modules (`src/`):** `types/workout.ts`, `data/presets.ts`, `utils/storage.ts`, `utils/xp.ts`, `utils/audio.ts`, `utils/analyzer.ts`, `utils/llm.ts`, `utils/export.ts`, `components/AccountMemorySection.tsx`.

## Running & Checks

Local development (frontend + API):

```bash
npm install
npm run dev:server
npm run dev
```

## Build & Verification

```bash
npm run build
npm run build:server
npm run test:security

docker build -t iron-hud .
docker run -p 8080:80 iron-hud
```
