# BLOCK 05 — Backend core (solid, typed, tested)

Goal: the backend every module plugs into, with **zero unhandled errors** and a clear contract for the frontend.

## Domain (refine as you see fit)
User & roles (patient, caregiver, therapist, admin) · Patient profile (affected side, impairments, language, text scale,
theme, consents) · CareLink (patient-granted, revocable access for caregiver/therapist) · ExerciseDefinition (versioned,
data-driven: module, landmarks, metric, phases, thresholds, cues ID/EN, safety notes, levels) · Programme/Prescription
(versioned) · Session → ExerciseAttempt → Rep (metrics, quality flags, device info, model versions) · Calibration
(neutral, max, healthy-side reference) · Assessment (face/speech/cognition screens) · SymptomCheck (pain, fatigue,
red flags) · Alert · Report · AuditLog.

## Build
- REST (or the protocol you choose) with an OpenAPI spec and a **generated, typed client** for the frontend.
- Validation everywhere; consistent error format with machine codes + i18n keys (the client shows a localised message).
- AuthN/AuthZ with role- and link-based access checks enforced server-side; rate limiting on auth; secure session handling.
- Idempotent **offline sync** endpoint for sessions recorded on-device (client UUIDs, conflict rules, retries).
- Migrations; seed script with synthetic demo patients (labelled synthetic), a therapist, and a caregiver.
- Exercise catalog seeded from the definitions chosen in Blocks 02–03 (cite sources per exercise in metadata).
- Background jobs (reports, summaries, alerts) through the worker.
- Tests: unit, API integration against a real Postgres in Docker, authorisation matrix tests (who can read/write what),
  sync idempotency tests, property-based tests for metric validators where useful.

## Acceptance
- `make test` green; coverage report; OpenAPI published at `/docs` (dev only).
- Authorisation matrix documented in `docs/api/AUTHZ.md` and fully tested.
- Load sanity: a few hundred concurrent session uploads without errors (simple k6/locust script).
Follow `prompts/_REPORT_FORMAT.md`.
