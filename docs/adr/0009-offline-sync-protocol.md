# ADR-0009: Offline-first sync protocol for recorded practice

- Status: accepted
- Date: 2026-12-05

## Context
Patients practise at home, often on phones with unreliable connectivity, and the exercise engine runs fully on the
device (ADR-0002/0007). Results must be stored locally first and uploaded later, possibly several times (retries,
two tabs, a caregiver's phone and the patient's tablet). Uploads must never duplicate, lose or corrupt data, and must
never overwrite a therapist's labels.

## Options considered
- **Server-generated ids + client mapping table** vs **client-generated UUIDs** → client UUIDs (v4/v7). Every record
  is addressable before it reaches the server, so retries are naturally idempotent.
- **CRDT / operation log** vs **document-level last-writer-wins** → LWW per session on `client_updated_at` (device
  time of the last local change). A session is written by one device; conflicts are rare and benign. Children
  (attempts, reps) are upserted, never deleted by sync, so an older or partial copy cannot erase data.
- **Whole-batch transaction** vs **per-item savepoint** → per item: one bad or foreign id is reported as
  `rejected` with a code while the rest of the batch is stored.
- **Separate endpoints per type** vs **one batch endpoint** → one `POST /patients/{id}/sync` carrying sessions
  (with attempts and reps), calibrations, assessments and symptom checks; online shortcuts exist where useful
  (`POST /patients/{id}/symptoms`).

## Decision
- Sessions: `INSERT … ON CONFLICT DO NOTHING RETURNING`; if it existed, lock it (`FOR UPDATE`), check ownership,
  then update only when the incoming `client_updated_at` is newer. Result per item: `created | updated | unchanged |
  rejected(code)`.
- Attempts and reps: one cached `INSERT … ON CONFLICT (id) DO UPDATE … WHERE parent_id = excluded.parent_id
  RETURNING id` executed with all rows (executemany). A row that conflicts with another parent returns nothing, and
  the session is rejected with `id_conflict`, rolled back to its savepoint. Rep labels (`label`, `labelled_by`,
  `labelled_at`) are not in the update set: therapist data is server-owned.
- Calibrations, assessments, symptom checks: immutable events (insert once, then `unchanged`).
- Safety rules run inline in the same transaction: red flags and BE-FAST positives create urgent alerts, pain ≥ 7 a
  warning; alerts have a `dedupe_key`, so re-sending never creates a second alert. Trend rules run in the worker.
- Validation refuses non-finite or absurd numbers, naive or future timestamps (> 24 h skew), unknown flags, duplicate
  ids/indices, oversized blobs and unknown fields (raw media cannot be smuggled in: `extra="forbid"`). Body limit
  2 MiB in the API (413) and 4 MB in Caddy.
- Requires the patient's `cloud_sync` consent (ADR-0008); without it the device keeps everything locally and the PWA
  shows `errors.consent_required`.

## Evidence
`apps/api/tests/test_sync.py`: resend → unchanged with identical row counts; newer copy updates and adds children;
older copy ignored; children never deleted; therapist label survives a device update; foreign ids rejected without
partial writes; one bad item does not fail the batch; 12 concurrent identical uploads → exactly 1 `created`, 11
`unchanged`; 12 invalid-payload cases with field-level error details. Load sanity (`make load`, results in
`docs/benchmark/results/load_sync_block05.json`): 440 uploads (400 unique + 40 duplicate retries, 30 reps each) at
32 and 300 concurrent connections, 0 errors, exactly 400 sessions stored; 79 uploads/s (p50 0.28 s) at 32 concurrent,
48 uploads/s (p50 4.8 s, queueing) at 300 concurrent on 2 workers.

## Consequences
- The PWA (Block 06/07) keeps an IndexedDB outbox and calls sync with exponential backoff; `ApiError.retryable` in
  `@regain/api-client` tells it which failures to retry.
- Device clocks can be wrong; LWW only orders copies of the *same* session from the same device, so skew is harmless
  there, and the 24 h future limit catches broken clocks.
