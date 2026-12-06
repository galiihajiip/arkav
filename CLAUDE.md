# CLAUDE.md — REGAIN

> Copy this file to the repository root in Block 00. Keep it short and current; move details into `docs/`.

## Mission
REGAIN (*Rehabilitation with Exercise Guidance and AI for Neuro-recovery*, tagline "Regain what matters") is an AI-powered, camera-and-microphone-only rehabilitation companion for post-stroke
survivors in Indonesia, most of them elderly. It covers **face, hand, upper limb/posture, speech,
cognition**, plus **mirror therapy / action observation**, a **BE-FAST emergency** path, and
**caregiver and therapist** views. It must run on what families already own: a phone, tablet,
or laptop webcam. Competition: Hackvidia, Arkavidia 11.0 (theme: *Human-Centered Engineering in
the AI Era*). Read `docs/01_CONTEXT_LOMBA.md` and `docs/02_PRD.md` before any major decision.

## How to work here
- **You have latitude.** Goals and quality bars are fixed; implementation choices are yours.
  Research current best practice, compare options, and pick the best. Record every non-trivial
  choice as an ADR in `docs/adr/NNNN-title.md` (context, options, decision, evidence).
- **Evidence over claims.** A repo's README metric is a claim until you reproduce it. Report
  reproduced numbers with the split method; flag leakage (same subject in train and test).
- **End-to-end first.** A thin working path through every layer beats a deep, unintegrated
  module. Never leave the main branch in a state where `docker compose up` fails.
- **No silent failure.** Every camera/mic/model/network failure has a visible, plain-language,
  bilingual recovery message for an elderly user.
- **Reference repos are read-only, but fully reusable.** They live under `references/`; never edit them
  in place. The team has the owners' permission to use and build on all of them, so copy, port, and adapt
  code, models, exercise definitions, and assets freely into our own codebase, and credit each source in
  `CREDITS.md`. Owner permission does not cover third-party datasets/models those repos depend on: record
  their terms in `docs/audit/LICENSES.md` and flag issues, but do not block prototype work on them.
- **Build the full vision.** Implement every module in the PRD; do not cut scope to a minimal MVP.
  Read `docs/10_IDEATION_DECISIONS.md` for the agreed name, narrative, research gaps and differentiator.
- **Privacy by default.** Video frames are processed on-device where possible; only derived
  landmarks/metrics go to the backend, and only with consent.
- **Not a medical device.** Never present output as a diagnosis. See `docs/08_SAFETY_PRIVACY_ETHICS.md`.
- **Verify before declaring done.** Run the tests, run the stack, exercise the flow (Playwright
  with a fake camera feed from the dataset videos). Say plainly what passed, what failed, what was skipped.

## Non-negotiable UX bars (details: `docs/05_ACCESSIBILITY_SPEC.md`)
- Body text ≥ 18 px at the smallest setting (default 20 px); touch targets ≥ 56 px; WCAG 2.2 AA contrast.
- Auto font scaling (OS/browser preference + in-app control), persisted per user.
- Bahasa Indonesia ⇄ English: auto-detected from the device, switchable in one tap, every string translated.
- Light / dark / high-contrast themes; follows the system by default.
- Installable PWA, works offline for exercises; responsive from 360 px phones to 27" desktops,
  iOS/iPadOS Safari, Android Chrome, Windows/macOS Chrome/Edge/Safari/Firefox.
- Camera exercise screens go **fullscreen** (or as large as the platform allows) with large overlay controls.
- Voice guidance (TTS) and simple voice commands; one-handed operation everywhere.

## Team
Four people. One teammate owns UI/UX visual design later: keep styling in design tokens and
presentational components so they can restyle without touching logic. See `docs/07_TEAM_WORKFLOW.md`.

## Commands
- `make up` — build + start db, redis, api, worker, web (Caddy HTTPS) and wait until healthy → https://localhost
- `make test` — API integration tests against real Postgres (`regain_test`, with coverage) + vision/speech/api-client/web unit tests + i18n check
- `make api-client` — after any API change: refresh `apps/api/openapi.json` + generated TS client (tests fail if stale)
- `make authz-doc` — after changing `apps/api/app/core/authz.py`: regenerate `docs/api/AUTHZ.md`
- `make seed-demo` — synthetic demo accounts (password in `apps/api/app/seed.py`) · `make load` — concurrent sync load sanity
- `make e2e` — Playwright against the running stack: smoke, axe in every theme × text size, layout matrix, patient journey
  with a fake camera, offline outbox, media errors · `make lighthouse` · `make screenshots` (docs/ui/screenshots) · `make exemplars` (local example videos)
- Coach (Block 13): adaptive rules `apps/api/app/services/adaptive.py`; LLM gateway `app/services/llm/` (off by default:
  `REGAIN_LLM_PROVIDER=off|mock|anthropic`); evaluation `docker compose run --rm -v $PWD:/repo -w /repo/apps/api api python -m
  app.services.llm.eval --all --out /repo/docs/benchmark/LLM_EVAL.md` (`--live` spends money: ask first). Never tune rules
  on `tests/llm_eval/heldout_v2.json`; add a new held-out set instead.
- Progress/reports (Block 14): `app/services/progress.py` (pure `compute()`), triage `services/triage.py`, PDF
  `services/pdf.py`, CSV schema `docs/api/CSV_SCHEMA.md` (update it with any column change), Web Push `services/push.py`
  (VAPID keys from settings or generated into `app_secrets`). Chart colours are tokens `chart1…4` (contrast-tested).
- `make lint` — ruff + TypeScript typecheck · `make bench` — ML benchmark in a container · `make reset` — wipe volumes
- Safety/security (Block 15): rules `apps/web/src/safety/safety.ts`, BE-FAST triggers `packages/vision/src/befast.ts`
  (BM-BEFAST-FACE: `ml/bench/bm_befast_face.py`); `make security` (gitleaks, npm/Python audits, live headers),
  `make backup` / `make restore FILE=…`. Non-safety E2E specs import `./test` (marks today's symptom check done).
- E2E hardening (Block 16): golden journeys `e2e/golden.spec.ts` (6 journeys × ID-light-smallest / EN-dark-largest; shared
  flows in `e2e/flows.ts`, extra fake devices via `deviceWith`), resilience `e2e/chaos.spec.ts`; client errors →
  `POST /api/v1/client-errors` (`client.error` in API logs); bundle budget `apps/web/scripts/check-bundle.mjs` runs in
  `pnpm build`; real-device checklist `docs/qa/DEVICE_MATRIX.md`.
- Demo & hand-off (Block 17): `make demo` (demo mode + synthetic story → `https://localhost/#/demo`, presenter path,
  sample camera; `make up` turns it off); design tokens for Figma `pnpm --filter @regain/ui-tokens export` →
  `docs/ui/tokens.studio.json`; `docs/ui/HANDOFF.md`, `docs/demo/DEMO_SCRIPT.md`, `docs/final/HACKING_DAY_PLAYBOOK.md`.
- `make certs` / `make lan-ip` — test on phones over Wi-Fi (see README)
- ML harness: `cd ml && .venv/bin/python bench/<script>.py`; speech ASR benchmark (same code as the app): `pnpm --filter @regain/speech exec tsx ../../ml/bench/bm_asr1.ts`
- pnpm 11 blocks dependency install scripts; allow-list lives in `pnpm-workspace.yaml` (`allowBuilds`).
- Exercises: edit `packages/vision/src/exercises.ts`, then `REGAIN_UPDATE_SNAPSHOT=1 pnpm --filter @regain/vision test` and
  `python apps/api/scripts/build_catalog.py` (changed definitions need a new `version`; the contract test enforces catalog = engine).
  Face moves (`packages/vision/src/face.ts`) and speech tasks (`packages/speech/src/tasks.ts`) follow the same snapshot rule.
  So do cognition games (`packages/cognition/src/games.ts`), mirror moves (`packages/vision/src/mirror.ts`) and the AOT
  exemplar library (`packages/vision/src/aotLibrary.ts`, generated by `ml/bench/build_aot_exemplars.py`; BM-AOT-1:
  `pnpm --filter @regain/vision exec tsx ../../ml/bench/bm_aot1.ts`). Block 12B: ADL tasks (`adl.ts`), function tests
  (`ftest.ts`) and phone-sensor moves (`motion.ts`) too. Generated: `popPriors.ts` + BM-PERS fixture
  (`ml/bench/export_pers_fixture.py`), ADL golden clip (`export_adl_fixture.py`), EMG simulator (`export_emg_sim.py`);
  object detector choice: `ml/bench/bm_obj1.py` (BM-OBJ-1).
- UI conventions: visual values only in `packages/ui-tokens` (+ `apps/web/src/app.css`); every string in
  `packages/i18n/src/{id,en}.ts` (en is type-checked against id); presentational components in `apps/web/src/components/ui.tsx`,
  shown in `#/galeri`; screens in `docs/ui/SCREENS.md`. Consent is never pre-ticked.
- API conventions: errors via `AppError(status, ErrorCode.x)` (+ `errors.x` in both web dictionaries); patient routes use
  `require(Perm.…)`; new Python deps → `uv pip compile … -o apps/api/requirements.lock` (see Dockerfile comment).
