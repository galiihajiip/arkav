# Block 05 — Backend core

## Outcome
The API now has the full domain every module plugs into. It covers:
- accounts with roles;
- patient-granted, revocable care links;
- consents;
- a versioned exercise catalog and programmes;
- an idempotent offline-sync endpoint for sessions → attempts → reps, calibrations, assessments and symptom checks;
- therapist rep labels;
- personal models (M11);
- alerts, reports built by the worker, the patient's access log, data export and account deletion.

Authorisation is relation-based and every cell of the matrix is tested against the real endpoints. Errors share one
format with i18n keys, and the PWA talks to the API through a generated, typed client.

## What was built / changed
- **Domain model + migration**: `apps/api/app/models/` covers users, auth_sessions, patient_profiles, consents,
  care_links, exercise_definitions, programmes, training_sessions, exercise_attempts, reps, calibrations,
  personal_models, assessments, symptom_checks, alerts, reports and audit_log. Migration:
  `migrations/versions/0002_domain_core.py`.
- **Core** (`app/core/`):
  - `errors.py`: one error body with an enumerated `ErrorCode`.
  - `security.py`: argon2id, opaque tokens, invite codes, Indonesian phone normalisation.
  - `ratelimit.py`
  - `authz.py`: the permission matrix, from which the AUTHZ.md doc is generated.
  - `deps.py`: current user and the `require(Perm.x)` patient access check.
  - `audit.py`
- **Routers** (`app/api/`):
  - `auth.py`: register, login, logout, me, password, delete.
  - `patients.py`: patients, profile, consents, invites/links, access log.
  - `catalog.py`: exercises, admin publish, programmes.
  - `training.py`: sync, sessions, labels, calibrations, assessments, symptoms, personal models.
  - `care.py`: alerts, reports, export.
  - `admin.py`
- **Services**:
  - `services/sync.py`: offline sync (ADR-0009).
  - `services/alerts.py`: inline safety alerts.
  - `services/reports.py`
  - `services/queue.py`
  - `services/catalog.py`
- **Worker** (`app/worker.py`): `build_report`, `evaluate_patient` (performance drop), and `inactivity_scan`, a daily cron at
  09:00 WIB.
- **Catalog**: `app/catalog/exercises.json`, built by `scripts/build_catalog.py`. It has 24 exercises across hand, upper
  limb, face, speech, cognition, mirror and ADL. The 4 *live* exercises mirror `packages/vision` exactly (a test checks
  this). Every entry cites its sources. The catalog is seeded on every API start and is idempotent.
- **Seed**: `app/seed.py`. `make seed-demo` adds a synthetic therapist, caregiver, admin and 2 patients with 3 weeks
  of plausible practice, all named "Demo …" with `is_synthetic: true`.
- **Typed client**: `packages/api-client` uses openapi-typescript 7.13 + openapi-fetch 0.17. It adds `ApiError`
  (`messageKey`, `retryable`), timeouts, and offline mapping. The schema snapshot is `apps/api/openapi.json`.
- **Web**: `apps/web/src/api.ts` now uses the client. 29 new i18n keys (ID/EN) cover every error code, alert and report
  string. The connection check shows *why* it failed (offline, timeout, server).
- **Ops**:
  - New make targets: `seed-demo`, `api-client`, `authz-doc`, `load`.
  - `make test` adds coverage plus the vision and api-client tests; `make lint` also typechecks api-client.
  - Caddy enforces a 4 MB body limit on `/api`.
  - The DB pool is configurable.
  - CI checks that the generated client is current and runs coverage.
- **Docs**: `docs/api/README.md` (team guide), `docs/api/AUTHZ.md` (generated), ADR-0008 and ADR-0009, and CREDITS.md
  (now filled in, including the Block 07 reuse).

## Decisions
- [ADR-0008](../adr/0008-auth-and-authorisation.md): opaque HttpOnly cookie sessions (bearer for scripts), argon2id,
  SameSite=Lax + Origin check, email-or-phone login, relation-based authorisation, admin without health-data access,
  404 for outsiders, invite codes, therapist verification, Redis rate limits, and consent enforced server-side.
- [ADR-0009](../adr/0009-offline-sync-protocol.md): client UUIDs, last-writer-wins per session, children upserted and
  never deleted, therapist labels server-owned, per-item savepoints, inline safety alerts with dedupe keys.
- Smaller choices:
  - Non-native enums (VARCHAR + CHECK), so new values are cheap migrations.
  - Consents are append-only events.
  - Audit log covers every write and every member read.
  - Keyset pagination for sessions.
  - `executemany` upserts for reps, because the compiled statement is cached. This made sync about 2× faster in the
    profile.

## Verification
- `make test`:
  - API: **238 passed, 2 skipped, coverage 96 %** against real Postgres 17. The 2 skipped tests need `docs/` and
    `packages/`, which the container does not mount; run with the whole repo mounted they pass (4/4 contract tests).
  - Vision: 32/32.
  - api-client: 4/4.
  - Web: 26/26 (including 22 "every error code is translated" cases).
  - i18n: 74 keys.
- `make lint`: ruff clean (0 warnings, after moving to SQLAlchemy 2.1 `distinct_on`), tsc clean for web and api-client.
- **Authorisation matrix**: 21 permissions × 8 actors = 168 parametrised cases. The actors are self, caregiver,
  verified therapist, unverified therapist, admin, stranger, revoked therapist and other patient. There are also
  tests for objects addressed by their own id, 401, and the access log.
- **Sync**: idempotent resend, last-writer-wins update and ignore, label preservation, foreign-id rejection without
  partial writes, batch isolation, 12 concurrent identical uploads → exactly 1 created, consent required and
  withdrawable, 12 invalid-payload cases, inline alerts created exactly once, BE-FAST alert, pagination.
- **Property-based (hypothesis)**: metric finiteness and bounds, rep time order, pain/fatigue scales, calibration
  range order.
- **`make load`** (`docs/benchmark/results/load_sync_block05.json`): 440 uploads each run (400 unique sessions of 3
  attempts × 10 reps, plus 40 duplicate retries).

  | Concurrent | Uploads/s | p50 | p95 | Errors | Sessions stored |
  |---|---|---|---|---|---|
  | 32 | 79 | 0.28 s | 1.0 s | 0 | 400 / 400 |
  | 300 | 48 | 4.8 s | 8.1 s | 0 | 400 / 400 |

  This used 2 uvicorn workers, with the load client in the same container. At 300 concurrent connections the latency
  is queueing; there were no errors and no duplicates.
- **Live stack** (`make up` + `make seed-demo`, through Caddy HTTPS):
  - Cookie login as the demo therapist works, and the token does not appear in the response body.
  - The two linked patients are listed.
  - A report request was built by the worker: status ready, 11 sessions, 277 reps, adherence 0.69.
  - The therapist gets 403 on the patient's access log.
  - `/api/docs` returns 200.
  - A cross-site POST returns 403.
- **`make e2e`**: 25 passed, 4 skipped (perf tests, gated by `REGAIN_PERF=1`). The live camera test still counts reps
  at 13 FPS on CPU.

## Known issues / risks / skipped items
- No password reset or email/SMS verification yet; both need a provider. Planned with Block 15.
- A caregiver cannot yet create an account *on behalf of* a patient; the patient registers with help on their own
  device. Decide in Block 06 onboarding.
- Throughput is CPU-bound in Python: about 30 ms of server time per 30-rep upload. This is ample for the expected
  load (one upload per patient per session). To scale, add workers or replicas; Postgres is not the bottleneck.
- Per-IP rate limits are generous because Indonesian mobile carriers use carrier-grade NAT. The per-account limit
  is what actually protects logins.
- The performance-drop rule (≥ 40 % fewer completed reps, last 3 sessions vs the 7 before) is a conservative
  placeholder. Tune it with therapists in Block 14.
- The PWA does not yet have the IndexedDB outbox that calls `/sync`. That belongs to Block 06/07 integration. The
  server side and the typed client, with `retryable`, are ready.
- The exercise-video dataset licence is still to be confirmed (CREDITS / LICENSES).

## Next steps & what the team needs to decide
- **Next block**: Block 06 (frontend shell: design tokens, packages/i18n, onboarding, login, consent screens, an
  offline outbox wired to `/sync`) puts this API in front of users.
- **Decide (team)**: should a caregiver be able to create and manage the account for a patient who cannot use a phone?
  This affects consent wording.
- **Decide (team)**: who verifies therapists in a pilot (puskesmas partner?) and how (STR number?).
- **Try it**: `make up && make seed-demo`, then open https://localhost/api/docs and log in as
  `terapis@demo.example.com` / `regain-demo-2026`.
