# Block 04 — Architecture decision, monorepo scaffold, Docker

## Outcome
`make up` builds and starts the full stack (PostgreSQL 17, Redis 7, FastAPI API, arq worker, Caddy serving the PWA over
local HTTPS) and waits until every service is healthy (2 min 7 s on first build, including image pulls). The hello path
PWA → Caddy → API → Postgres → UI works and is covered by API integration tests and Playwright E2E on three device
profiles. CI mirrors the same checks.

## What was built / changed
- ADR-0006 (stack). `apps/api` (FastAPI, async SQLAlchemy, Alembic `0001_ping`, structlog with request IDs, `/health`,
  `/ready`, `POST /api/v1/hello`, arq worker, Dockerfile with non-root user + healthcheck, pytest suite).
- `apps/web` (Vite + React 19 + TS PWA: manifest, maskable icons, Workbox service worker, ID/EN auto-detect + one-tap
  switch, 5-step text scale 18–32 px, light/dark/high-contrast/system themes from design tokens, hello check UI, vitest).
- `deploy/caddy` (multi-stage build → static + reverse proxy, `tls internal`, CSP/HSTS/Permissions-Policy headers),
  `deploy/postgres/init-test-db.sql`.
- Root: `docker-compose.yml` (profiles default + `bench`), `.env.example`, `Makefile`, `package.json`,
  `pnpm-workspace.yaml`, `playwright.config.ts`, `e2e/smoke.spec.ts`, `.github/workflows/ci.yml`, `README.md`,
  `CLAUDE.md` commands.

## Verification (actual results)
- `make up`: db, redis, api, worker, web all `healthy`; `curl -k https://localhost/ready` → `{"status":"ok","database":"ok","redis":"ok"}`.
- `make test-api`: 5 passed (real Postgres `regain_test`, Alembic migrations applied from scratch).
- `make lint`: ruff "All checks passed!", `tsc --noEmit` clean.
- Web unit tests: 4 passed; i18n check: 14 keys in sync; `vite build` OK (9 precache entries, 225 KiB).
- `pnpm exec playwright test`: **24 passed** (desktop Chromium, iPhone 15 WebKit, Galaxy Tab S9 Chromium): hello flow with
  zero console errors and service-worker registration, language auto-detect/switch, largest text without horizontal scroll,
  axe WCAG 2.2 AA (no serious/critical) in light, dark and high-contrast, manifest + `sw.js`.

## Issues found and fixed
- asyncpg rejects multi-statement SQL in one execute (test schema reset) → split.
- ruff B008 on `Depends()` defaults → `Annotated` dependency alias.
- Node 26's experimental global `localStorage` is undefined and shadows jsdom's → in-memory Storage in `tests/setup.ts`.
- pnpm 11 blocks dependency build scripts → `allowBuilds: { esbuild: true }`.
- Chromium refuses the service-worker script under an untrusted local CA even with `ignoreHTTPSErrors` → Chromium test
  projects launch with `--ignore-certificate-errors` and the test asserts the SW actually registers.

## Known issues / skipped
- CI workflow written but not yet run on GitHub (no remote configured).
- Real-device (iPhone/Android over LAN) check not done yet; README documents the steps (`make certs`, `REGAIN_LAN_ADDRESS`).
- `REGAIN_setup_pack/` and its zip still at the root (git-ignored); remove when the team agrees.
- Multi-arch images: built natively on arm64; amd64 build to be verified in CI.

## Next steps
Blocks 05 (backend core), 06 (frontend shell), 07 (vision engine) can now proceed in parallel branches.
