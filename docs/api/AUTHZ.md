# Authorisation matrix

Generated from `apps/api/app/core/authz.py` (`make authz-doc`); do not edit by hand. Every cell is tested in
`apps/api/tests/test_authz_matrix.py` against the real endpoints.

## Patient data
Rows are permissions on one patient's data; columns are the caller's relation to that patient.
✅ allowed · ❌ denied (403) · 🚫 not visible (404: the patient's existence is not revealed).

| Permission | self | caregiver | therapist | therapist_unverified | admin | none |
|---|---|---|---|---|---|---|
| `profile.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `profile.write` | ✅ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `consent.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `consent.write` | ✅ | ❌ | ❌ | ❌ | 🚫 | 🚫 |
| `links.read` | ✅ | ❌ | ❌ | ❌ | 🚫 | 🚫 |
| `links.manage` | ✅ | ❌ | ❌ | ❌ | 🚫 | 🚫 |
| `programme.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `programme.write` | ❌ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `recordings.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `recordings.write` (needs consent `cloud_sync`) | ✅ | ✅ | ✅ | ❌ | 🚫 | 🚫 |
| `reps.label` | ❌ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `personal_models.read` | ✅ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `personal_models.write` | ✅ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `symptoms.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `symptoms.write` | ✅ | ✅ | ✅ | ❌ | 🚫 | 🚫 |
| `alerts.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `alerts.ack` | ✅ | ✅ | ✅ | ❌ | 🚫 | 🚫 |
| `reports.read` | ✅ | ✅ | ✅ | ✅ | 🚫 | 🚫 |
| `reports.create` | ✅ | ✅ | ✅ | ❌ | 🚫 | 🚫 |
| `access_log.read` | ✅ | ❌ | ❌ | ❌ | 🚫 | 🚫 |
| `notes.read` | ✅ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `notes.write` | ❌ | ❌ | ✅ | ❌ | 🚫 | 🚫 |
| `export` | ✅ | ❌ | ❌ | ❌ | 🚫 | 🚫 |

Relations: **self** = the patient; **caregiver** / **therapist** = an *active* link the patient granted with an
invite code (revocable by the patient at any time, or by the member leaving); **therapist_unverified** = a
therapist account an admin has not verified yet (read-only); **admin** = platform administrator, deliberately
without access to health data; **none** = anyone else, including pending or revoked links.

## Platform
| Action | Who |
|---|---|
| `catalog.read` | anyone (no login) |
| `catalog.write` | admin |
| `users.list` | admin |
| `users.verify_therapist` | admin |
| `audit.read_all` | admin |
| `account.self (me, password, delete, export)` | any logged-in user |
| `links.accept (invite code)` | caregiver (caregiver invites), therapist (therapist invites) |
| `links.leave (revoke own membership)` | the linked caregiver/therapist |

## Rules enforced server-side
- Every patient-scoped route resolves the caller's relation in one place (`app/core/deps.py: patient_access`).
- Objects addressed by their own id (session, rep, alert, report, link) are loaded first, then the same check
  runs against their patient; failures return 404, never the object.
- Uploads (`recordings.write`) also require the patient's `cloud_sync` consent (UU PDP: explicit consent).
- Reads of a patient's data by a caregiver or therapist and every write are recorded in the audit log; the
  patient can read who accessed their data (`access_log.read`).
- Unsafe methods from a browser must come from the app's own origin (Origin check + SameSite=Lax cookie).
