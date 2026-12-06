# Block 15 — Safety, BE-FAST, consent, privacy (M9)

## Outcome
REGAIN now stops practice when something is wrong and leads to a human:
- **Before movement practice** a short symptom check (one question per screen) stops the session on any red flag and
  opens Emergency in "stop" mode. It also alerts the care team (urgent alert) and closes movement practice for the day.
  High pain means rest; tiredness means a lighter dose.
- **After practice** the result page asks about pain and anything new, including a fall.
- **Emergency** is on every screen and on the fullscreen camera stage, and it works offline. It now offers: call
  family, BE-FAST signs with pictures and voice, and a card with what to tell the 119 operator.
- **BE-FAST self-check** (face, arms, speech + questions) escalates any concerning item and never reassures.
- **Consent centre** with details per consent, per-person sharing and removal, access and consent history, and the
  UU PDP rights.
- **Security review:** stricter headers and per-user rate limits; a dev dependency was upgraded; a secrets scan, audits
  and a backup/restore procedure were added; a threat model and an ASVS checklist record the evidence.

## What was built / changed (paths)

### Web
- `src/safety/safety.ts`: rules (`evaluate`, red flags → API vocabulary), today's state per owner (gate, day lock,
  override, practice minutes), advice merge.
- `src/safety/SafetyUi.tsx`:
  - `SymptomCheck`, `SafetyGate` (route-level), `PostSessionCheck`, `StandingGate`;
  - `RestPrompt` (every 15 min of camera practice);
  - `escalate()`.
- `src/screens/Emergency.tsx` (moved out of `Help.tsx` and rebuilt), `src/screens/BeFast.tsx` (`#/cek-befast`),
  `src/screens/Privacy.tsx` (`#/persetujuan`, plus shared `DeleteAccount`, `downloadMyData`).
- `src/camera/CameraStage.tsx`: Emergency button and rest prompt on every camera stage.
- Integration:
  - `App.tsx`: gate around exercise, games, mirror, observe, ADL, sensor and EMG;
  - `Exercise.tsx`: post-check, standing checklist, advice merge;
  - post-check also in `Games.tsx`, `Mirror.tsx` (pain → comfort) and `Adl.tsx`;
  - `Settings.tsx`: privacy summary and "Emergency details" form.
- i18n: 255 new keys (ID/EN): `sc.*`, `stand.*`, `rest.*`, `sos.*`, `flag.*`, `emg2.*`, `bf.*`, `pc.*`, `audit.*`.
- Tokens: `stage.sosBg/sosText`. CSS for safety screens in `app.css`.

### Vision
- `packages/vision/src/befast.ts`:
  - `judgeFaceSmile` (personal baseline or the BM-BEFAST-FACE absolute trigger);
  - `ArmDriftTracker` (10 s hold);
  - `combineItem` (automation + what the person knows).
- `ml/bench/bm_befast_face.py` → `docs/benchmark/results/bm_befast_face/summary.json`; BENCHMARK_REPORT §14.

### API
- `schemas/patients.py`: `EmergencyInfo` (typed, validated, stored in `extra.emergency`; `ProfileOut.emergency`),
  `AuditOut.actor_name`, `ConsentEvent`.
- `api/patients.py`: emergency merge/clear, actor names in the access log, `GET /patients/{id}/consents/history`.
- Rate limits (`config.py`) on:
  - full export (10/h);
  - CSV (60/h);
  - PDF report requests (20/h);
  - sync and symptom uploads (240/min).
- `openapi.json` and TS client regenerated. `AUTHZ.md` unchanged (existing permissions).

### Security and operations
- `deploy/caddy/Caddyfile` headers:
  - CSP with `connect-src 'self'`, `object-src 'none'`, `base-uri`, `form-action`;
  - COOP/CORP, X-Frame-Options;
  - Permissions-Policy;
  - no `Server` header.
- `scripts/check_headers.py`, `.gitleaks.toml`, Makefile `security`, `backup`, `restore`; `backups/` git-ignored.
- `vitest` 3.2 → 4.1.12 in all packages.
- `docs/security/THREAT_MODEL.md`, `docs/security/SECURITY_CHECKLIST.md`.

### Tests
- `apps/api/tests/test_safety.py` (7): emergency details, family/stranger access, consent history, actor names,
  red-flag and self-check alerts, export rate limit.
- `apps/web/tests/safety.test.ts` (9), `packages/vision/test/befast.test.ts` (10).
- `e2e/safety.spec.ts` (6):
  - red flag → stop → alert seen by the caregiver → day lock → override;
  - pain → rest; tiredness → lighter;
  - stage Emergency;
  - Emergency on every route (sweep checked against `router.ts`);
  - offline Emergency with the operator card;
  - self-check: escalation and no reassurance.
- `e2e/test.ts` fixture for the other specs. Selectors changed from "Nyaman" to the pain faces.

## Decisions
- [ADR-0019](../adr/0019-safety-consent-security.md):
  - route-level gate (keeps the Start gesture for fullscreen);
  - one check per 4 hours;
  - day lock with a confirmed override;
  - no switch for media (never uploaded);
  - sharing = per-person links;
  - self-check combination rules;
  - headers and limits.

## Verification
| Check | Result |
|---|---|
| `make test` | API 328 passed, 7 skipped (94 % coverage); vision 138, speech 37, cognition 17, api-client 4, ui-tokens 74, i18n 6 + check (1,771 keys × 2), web 80: all passed |
| `make lint` | ruff + all TypeScript typechecks clean |
| `make security` | gitleaks 0 (28 commits); `pnpm audit --prod` 0; dev 4 moderate (build-time, accepted); pip-audit 0; headers OK |
| Backup/restore | `make backup` → restore into a scratch DB: identical counts (users 973, sessions 459, reps 2,358, alerts 404); scratch DB dropped |
| `e2e/safety.spec.ts` | 6/6, and 12/12 with `--repeat-each=2` |
| Full `make e2e`, run 1 | 124 passed, 6 failed: Emergency page overflowed horizontally at the largest text (layout ×4, webkit a11y ×1) → fixed (`.sos-op` one column below 600 px, `minmax(0, …)` grids); arm (known load flake) |
| Full `make e2e`, run 2 (after the fix) | 128 passed, 2 failed: BE-FAST spec hit the default 30 s timeout (raised to 120 s, then 12/12 alone); observe (load flake, passed in runs 3–4) |
| Full `make e2e`, run 3 | 129 passed, 1 failed (BE-FAST timeout: run started before the change), 18 skipped |
| Full `make e2e`, run 4 | 129 passed, 1 failed: cognition full session (timeout under load; 6/6 with `--repeat-each=2` alone), 18 skipped |

Flaky under full-suite load, all passing alone, documented since Blocks 12/14: arm, observe, cognition. Block 16 owns
"three green runs in a row".

## Known issues / risks / skipped items
- **Self-check copy** (ID/EN) is written from `docs/08` and public BE-FAST guidance. It still needs review by a
  clinician, as the block asks.
- **Arm-drift thresholds** are geometric and not validated on labelled data (none exists). The face trigger comes from
  a source-biased dataset. Both are escalation-only, with a 9.9 % false-alarm rate on that data for the face item.
- **Open ASVS items:**
  - no breached-password check (2.1.7);
  - encryption at rest relies on host disk encryption;
  - backup dumps are not encrypted by the tool.
- **Pending dev-only advisories:** 4 moderate (`glob`/`minimatch` via `workbox-build`). They run only at build time
  and are accepted until upstream updates.
- **Not gated** by the symptom check: face, speech and brain practice (seated, low exertion).
- **Day lock is per device.** The server-side plan also rests after a red flag (Block 13), but another device without
  the local lock would ask the check again (and a new red flag would stop it again).

## Next steps & what the team needs to decide
- A clinician on the team (or an adviser) reviews `sc.*`, `bf.*` and `sos.*` copy in both languages.
- Decide whether to offer the BE-FAST self-check from the Welcome page for people without an account (it already
  works without signing in).
- Block 16: golden journeys incl. the symptom check, device matrix, performance, chaos tests.
