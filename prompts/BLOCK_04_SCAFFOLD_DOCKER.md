# BLOCK 04 — Architecture decision, monorepo scaffold, Docker

Goal: a production-shaped skeleton where **`make up` brings the entire stack to healthy on a fresh machine**, with CI,
tests, and every layer wired end-to-end (a "hello" request flows from the PWA through the API to the DB and back,
visible in the UI).

## Decide (ADR each; use evidence from Blocks 01–03)
- Frontend framework & build (e.g. React + Vite PWA, Next.js, SvelteKit…), state/data fetching, styling approach
  compatible with design tokens, component workshop (Storybook or similar).
- Backend language/framework (FastAPI is the draft; choose what is best for the ML/speech needs), ORM & migrations,
  auth approach (patient-friendly: PIN / magic link / caregiver-managed accounts; therapists: stronger auth).
- DB (PostgreSQL draft), queue/cache, object storage (only if consented media upload is kept), ASR/TTS/LLM serving.
- Local HTTPS for LAN device testing (camera/mic need a secure context): Caddy internal CA / mkcert. Document how a
  teammate opens the app on an iPad/Android phone on the same Wi-Fi.
- Monorepo tooling (pnpm workspaces / turborepo / uv workspaces…).

Revisit `docs/03_ARCHITECTURE_DRAFT.md` freely; update it to match the decisions.

## Build
- Monorepo layout; `docker-compose.yml` with profiles `dev`, `demo`, `bench`; health checks; named volumes; multi-arch
  images (arm64 + amd64); non-root containers; `.env.example` with every variable documented.
- `Makefile`: `up`, `down`, `logs`, `test`, `lint`, `e2e`, `bench`, `seed`, `demo`, `reset`, `certs`.
- CI (GitHub Actions): lint, typecheck, unit tests, build images, a Compose smoke test, a Playwright smoke test,
  i18n key coverage, axe check.
- Model asset pipeline: models are downloaded by script with checksums into a volume or static dir, never committed;
  serve with correct MIME types and long-cache headers; the service worker precaches what offline mode needs.
- Observability basics: structured logs, request IDs, `/health` and `/ready`, client error reporting into the API.
- Update root `CLAUDE.md` "Commands" section.

## Acceptance
- Fresh clone → `cp .env.example .env && make up` → all services healthy in < 5 min on a laptop (after first image pull).
- `make test` and the CI pipeline pass. Hello flow visible in the browser over HTTPS on localhost and on a phone on LAN.
- README quick-start that a teammate can follow without help (have it tested by reading it literally).

You may now remove `REGAIN_setup_pack/` from the root if everything has been copied (ask first).
Follow `prompts/_REPORT_FORMAT.md`.
