# ADR-0006: Application stack and monorepo layout

- Status: accepted
- Date: 2026-12-04

## Context
REGAIN needs an installable, offline-capable PWA with heavy on-device vision, a typed backend that shares Python with the
ML harness, background jobs (reports, alerts, summaries), and one-command local deployment over HTTPS (camera/mic need a
secure context on LAN devices such as an iPad testing against a laptop). The healthiest reference repos (HTV, neuros-rehab)
use Vite + React + TypeScript + `@mediapipe/tasks-vision`; StrokeCare and Stroke_Rehab_System use FastAPI.

## Options considered
- Frontend: **Vite + React + TS** (SPA/PWA, fast, matches references) vs Next.js (SSR unnecessary for a camera-first PWA,
  heavier offline story) vs SvelteKit (team familiarity lower; fewer references).
- Backend: **FastAPI + SQLAlchemy 2 (async) + Alembic + Pydantic v2** (same language as ML, OpenAPI for typed client) vs
  Node/Nest (second language for ML integration).
- Jobs: **arq** (asyncio, Redis, tiny) vs Celery (heavier) vs RQ (sync).
- Proxy/TLS: **Caddy** with `tls internal` (automatic local CA, HTTP/3, simple config) vs nginx + mkcert.
- Monorepo: **pnpm workspaces** for JS; **uv** for Python.

## Decision
```
apps/web     Vite + React + TS PWA (served as static files by Caddy)
apps/api     FastAPI app + arq worker (same image, different command), Alembic migrations
ml/          benchmark harness (Block 03)
packages/    shared TS packages (ui-tokens, i18n, vision) added in Blocks 06–07
Caddy        https://localhost (and LAN IP) → web static + /api → api
Postgres 17, Redis 7
```
Compose profiles: default (full stack), `bench` (ML harness). `make up` brings everything to healthy.

## Consequences
- The OpenAPI schema generates the web client's types (Block 05).
- The worker shares models/config with the API, avoiding drift.
- Phones on the same Wi-Fi must trust Caddy's local root CA once (documented in README).
