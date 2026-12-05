# REGAIN API: guide for the team

Interactive docs (dev/demo only): **https://localhost/api/docs** · schema: `apps/api/openapi.json` (committed).

## Use it from the PWA
```ts
import { api, unwrap, ApiError } from "@regain/api-client";

const me = unwrap(await api.GET("/api/v1/auth/me"));              // fully typed from the OpenAPI schema
try {
  await api.POST("/api/v1/patients/{patient_id}/sync", { params: { path: { patient_id } }, body }).then(unwrap);
} catch (e) {
  if (e instanceof ApiError) show(t(lang, e.messageKey));          // e.g. errors.consent_required, errors.network_error
  if (e instanceof ApiError && e.retryable) keepInOutbox();         // offline / 429 / 5xx → retry later
}
```
After changing the API: `make api-client` (refreshes `openapi.json` and `packages/api-client/src/schema.d.ts`);
`make test` fails if the snapshot is stale.

## Errors
Every error has the same body: `{"error": {"code", "message_key", "details": [{loc, type, msg}], "request_id"}}`.
`code` is enumerated in the schema (`ErrorCode`); the PWA has a translated `errors.<code>` message for every code in
both languages (checked by `apps/web/tests/api-errors.test.ts`). Validation details never echo the submitted values.

## Auth
- `POST /api/v1/auth/register` (patient | caregiver | therapist) and `POST /api/v1/auth/login` with email **or** phone
  (`0812…`, `+62 812…`). The PWA uses the HttpOnly cookie (default); scripts pass `"transport": "bearer"`.
- `GET /api/v1/auth/session` → `{user | null}` (always 200: the PWA's "who am I" check without a 401 in the console)
- `GET/PATCH /api/v1/auth/me` (name, preferences: lang, text_scale 0.9–1.6, text_auto, theme, voice, voice_commands, controls_side), `POST /auth/password`
  (signs out other devices), `POST /auth/logout`, `DELETE /auth/me` (erases a patient's data).
- Unsafe requests from a browser must come from our own origin (Origin check) → `errors.csrf_origin` otherwise.

## Who can do what
See [AUTHZ.md](AUTHZ.md) (generated from code, every cell tested). Caregivers and therapists get access only through a
patient's invite code: `POST /patients/{id}/invites` → code `ABCD-EFGH` → `POST /links/accept`.

## Main resources
| Area | Endpoints |
|---|---|
| Patients | `GET /patients` (mine/linked, with last session + open alerts), `GET /patients/{id}`, `PATCH …/profile` |
| Consent | `GET/POST /patients/{id}/consents` (cloud_sync, caregiver_alerts, ai_summary, research) |
| Links | `POST …/invites`, `POST /links/accept`, `GET …/links`, `GET /links/mine`, `DELETE /links/{id}` |
| Catalog | `GET /exercises[?module=]`, `GET /exercises/{slug}[?version=]`, admin `PUT /admin/exercises/{slug}` |
| Programme | `GET …/programme` (active), `GET …/programmes` (history), therapist `POST …/programmes` |
| Practice | `POST …/sync` (offline batch, ADR-0009), `GET …/sessions` (cursor pages), `GET /sessions/{id}` |
| Labels & models | therapist `PUT /reps/{id}/label`; `GET/POST …/personal-models` (M11, latest per exercise+side) |
| Calibration & assessments | `GET …/calibrations` (latest per exercise/side/kind), `GET …/assessments` |
| Symptoms & alerts | `POST/GET …/symptoms`, `GET …/alerts[?open_only=]`, `POST /alerts/{id}/ack` |
| Reports | `POST …/reports` → 202 pending, poll `GET /reports/{id}` (built by the worker), `GET …/reports` |
| Privacy | `GET …/access-log` (who read/changed my data), `GET …/export` (all my data as JSON) |
| Admin | `GET /admin/users`, `POST /admin/users/{id}/verify` (therapists), `GET /admin/audit` |

## Demo data
`make seed-demo` adds **synthetic** accounts (all named "Demo …", `is_synthetic: true`), password `regain-demo-2026`:
`terapis@demo.example.com` (verified therapist), `keluarga@demo.example.com` (caregiver), `budi@demo.example.com` and
`wati@demo.example.com` (patients with three weeks of synthetic practice), `admin@demo.example.com`.
Never load demo data on a public deployment.
