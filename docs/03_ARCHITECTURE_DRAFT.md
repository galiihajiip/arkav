# 03 — Architecture draft (a starting point, not a mandate)

Claude Code may replace any part of this after research, via an ADR with evidence.

## Shape

```
┌───────────────────────────── Client (PWA) ─────────────────────────────┐
│ UI shell (a11y, i18n ID/EN, themes, font scale)                         │
│ Camera stage (fullscreen) ── Vision engine (Web Worker / WebGPU / WASM)  │
│     hand · pose · face landmarkers → smoothing → kinematics → rep FSM    │
│ Audio stage ── speech features (WebAudio) · optional on-device ASR      │
│ Coach (TTS + voice commands) · Games · Offline store (IndexedDB)        │
└──────────────┬──────────────────────────────────────────────────────────┘
               │ HTTPS JSON (derived metrics only) · background sync
┌──────────────▼──────────── API (e.g. FastAPI) ──────────────────────────┐
│ auth & roles · profiles · programmes · sessions/reps · alerts · reports │
│ scoring service (server-side models that cannot run on-device)          │
│ LLM gateway (provider-agnostic, guardrails, template fallback)          │
└──────┬───────────────────────┬──────────────────────┬───────────────────┘
       │                       │                      │
  PostgreSQL              Redis (queue/cache)    ML worker(s) (speech ASR,
  (TimescaleDB optional)                          batch scoring, PDF reports)
```

Reverse proxy with local HTTPS (camera and mic require a secure context on LAN devices such as an
iPad testing against a laptop): e.g. Caddy with an internal CA or mkcert.

## Suggested Docker Compose services
`web` (static PWA build or dev server) · `api` · `worker` · `db` · `redis` · `proxy` ·
optional `asr` (GPU optional, CPU fallback) · optional `bench` profile for the benchmark harness.
Requirements: health checks, named volumes, `.env.example`, Apple Silicon + x86 images, a `dev` and a
`prod`/`demo` profile, `make up` brings everything to healthy in one command.

## Suggested monorepo layout
```
regain/
├── CLAUDE.md  CREDITS.md  Makefile  docker-compose.yml  .env.example
├── apps/web/            # PWA
├── apps/api/            # backend
├── apps/worker/         # async/ML jobs
├── packages/vision/     # shared TS: landmark → kinematics → rep FSM → scores (pure, unit-tested)
├── packages/ui-tokens/  # design tokens owned by the UI/UX teammate
├── packages/i18n/       # id.json, en.json + type-safe keys
├── ml/                  # benchmark harness, notebooks, model cards, export scripts
├── docs/                # this pack + adr/ + audit/ + benchmark/
├── references/repos/    # downloaded repos (read-only, git-ignored)
└── references/datasets/ # datasets (git-ignored)
```

## Key design ideas
- **Exercise = data, not code.** An exercise definition (landmarks used, metric function, phases,
  thresholds, cues in ID/EN, safety notes, difficulty levels) drives a generic runtime. New exercises
  need no new UI code. Several reference repos already do this (`src/lib/exercises.ts` in HTV-main,
  `exercise_catalog.py` in Stroke_Rehab_System).
- **Pure, testable kinematics package** shared by the browser and the benchmark harness. Same code path
  measured offline and used live. Golden tests are produced from dataset videos.
- **Calibration first**: neutral pose + comfortable maximum + healthy-side reference per user.
- **Quality gate** before scoring: visibility/confidence, framing, lighting, motion blur.
- **Offline-first sync**: sessions recorded locally and synced idempotently (client-generated UUIDs).
- **Provider interfaces** for ASR, TTS, and LLM so cloud/offline implementations can be swapped.
