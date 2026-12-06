<p align="center"><img src="apps/web/public/brand/regain-wordmark-green-on-cream.svg" alt="REGAIN" width="420"></p>

# REGAIN

*Rehabilitation with Exercise Guidance and AI for Neuro-recovery* · **Regain what matters.**

AI-guided home rehabilitation for stroke survivors in Indonesia: hand, arm, face, speech and cognition practice with
on-device computer vision, therapist-calibrated personal models, and family/therapist dashboards.
Hackvidia, Arkavidia 11.0.

## Quick start (one command)

Requirements: Docker Desktop, `make`. For development also Node ≥ 22 + pnpm, and Python 3.12 + uv.

```bash
cp .env.example .env     # optional, `make up` does this for you
make up                  # builds and starts db, redis, api, worker, web; waits until all are healthy
```

Open **https://localhost**. The browser warns about the certificate the first time (Caddy's local CA): accept it, or run
`make certs` and trust `regain-local-root.crt`. Create an account (or `make seed-demo` for demo accounts), or try an
exercise without one. Help → **Cek koneksi / Check connection** shows whether the PWA → API → PostgreSQL path works.

| Command | What it does |
|---|---|
| `make up` / `make down` | Start / stop the stack |
| `make logs`, `make ps` | Follow logs, show service health |
| `make test` | API integration tests (real Postgres) + web unit tests + i18n check |
| `make e2e` | Playwright smoke tests (desktop Chrome, iPhone WebKit, Android tablet) against the running stack |
| `make lint` | ruff + TypeScript typecheck |
| `make bench` | Re-run the exercise-video benchmark in a container |
| `make reset` | Stop and **delete** local data volumes |
| `make seed-demo` | Add synthetic demo accounts and 3 weeks of practice (see `docs/api/README.md`) |
| `make api-client` | Regenerate the OpenAPI snapshot and typed TS client after an API change |
| `make load` | Load sanity: hundreds of concurrent offline-sync uploads |
| `make lighthouse` | Lighthouse accessibility/best-practices for every screen |
| `make screenshots` | Device-matrix screenshots into `docs/ui/screenshots/` |

## Open it on a phone or tablet (same Wi-Fi)
Camera and microphone only work on HTTPS. To test on a real device:
1. `make lan-ip` → e.g. `192.168.1.23`; set `REGAIN_LAN_ADDRESS=192.168.1.23` in `.env`, then `make up`.
2. `make certs` → send `regain-local-root.crt` to the device and trust it
   (iOS: Settings → General → VPN & Device Management → install, then Settings → General → About → Certificate Trust
   Settings → enable; Android: Settings → Security → Encryption & credentials → Install a certificate → CA certificate).
3. Open `https://192.168.1.23` on the device.

## Repository layout
```
apps/web        PWA (Vite + React + TypeScript), served by Caddy
apps/api        FastAPI API + arq worker, Alembic migrations, pytest integration tests
deploy/         Caddy (HTTPS, security headers, /api proxy), Postgres init
ml/             Benchmark harness (MediaPipe landmarks, personal models, speech baseline)
e2e/            Playwright tests
packages/       vision (exercise engine), api-client (typed API client), ui-tokens (design tokens), i18n (ID/EN)
docs/           PRD, architecture, ADRs, audit, benchmark report, preliminary-stage material, progress reports
prompts/        Claude Code build blocks
references/     Downloaded reference repos and datasets (git-ignored, read-only)
```

## Key documents
- Product: `docs/02_PRD.md`, `docs/10_IDEATION_DECISIONS.md`
- Evidence: `docs/benchmark/BENCHMARK_REPORT.md`, `docs/audit/REPO_AUDIT.md`
- Decisions: `docs/adr/`
- UI: `docs/ui/README.md` (designer handoff), `docs/ui/SCREENS.md`, https://localhost/#/galeri
- API: `docs/api/README.md` (guide), `docs/api/AUTHZ.md` (who can do what), https://localhost/api/docs
- Proposal material: `docs/preliminary/`

REGAIN is a rehabilitation companion, **not a medical device**; it does not diagnose. In an emergency call **119**.
