# REGAIN threat model (Block 15)

Scope: the web app (PWA), API, worker, database, Redis and Caddy as run by `docker compose`, plus the optional LLM
provider. Method: data-flow diagram, then STRIDE per trust boundary. The evidence for each control is listed in
[SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md).

## 1. What we protect

| Asset | Why it matters | Where it lives |
|---|---|---|
| Health data: sessions, repetitions, symptoms and red flags, journal, assessments (BE-FAST, face), alerts | Specific personal data under UU No. 27/2022 (PDP); misuse harms the patient | Postgres (server, only with the `cloud_sync` consent); IndexedDB/localStorage (device) |
| Raw camera video and microphone audio | Most sensitive; identifies the person and the home | **Never leaves the device.** Processed in workers; nothing is uploaded |
| Account credentials and sessions | Account takeover exposes health data | argon2id hashes; opaque session tokens (only their hash is stored) |
| Care links (who may see whom) | Wrong link means a stranger sees health data | `care_links`, invite codes (hashed, single use, 7 days) |
| Emergency details (family phone, address, blood thinner) | Personal data; needed offline in an emergency | Profile `extra.emergency` (server); cached account on the device |
| Safety behaviour (red-flag stop, 119 path) | A failure can delay emergency care | Web app (works offline) |
| Audit log | Transparency for the data owner | `audit_log` (server) |

## 2. Data flow and trust boundaries

```mermaid
flowchart LR
  subgraph Device["Device (trust boundary 1: the person's phone/laptop)"]
    CAM[Camera / mic] --> W[Vision & speech workers]
    W --> UI[REGAIN PWA]
    UI <--> IDB[(IndexedDB outbox, history; localStorage safety state, cached account)]
  end
  UI -- "TLS (Caddy), cookie session, numbers only, with consent" --> CADDY[Caddy: TLS, headers, 4 MB body cap]
  subgraph Server["Server (trust boundary 2)"]
    CADDY --> API[FastAPI: authn, authz matrix, validation, rate limits, audit]
    API --> PG[(Postgres)]
    API --> RD[(Redis: rate limits, queue)]
    WK[Worker: alerts, push, PDF, LLM] --> PG
  end
  WK -- "TLS; aggregated numbers, no name/contact, only with ai_summary consent" --> LLM[(LLM provider, optional)]
  WK -- "Web Push (encrypted payload, generic text)" --> PUSH[(Browser push service)]
  FAM[Family / therapist device] -- "TLS, own session, link required" --> CADDY
```

Boundaries: (1) device ↔ server, (2) server ↔ third parties (LLM, push service), (3) between roles on the server
(patient ↔ caregiver ↔ therapist ↔ admin).

## 3. STRIDE

| # | Threat | Boundary | Mitigation (status) | Residual risk |
|---|---|---|---|---|
| S1 | Password guessing / credential stuffing | 1 | argon2id (RFC 9106 low-memory profile); per-IP and per-account login limits with `Retry-After`; register limit per IP (✅) | No second factor; elderly users choose weak passwords. Minimum 8 characters only |
| S2 | Session theft (XSS, network) | 1 | HttpOnly + Secure + SameSite=Lax cookie; opaque token hashed at rest; TLS everywhere; strict CSP without inline scripts or eval (✅) | A stolen unlocked phone is signed in for up to 30 days (shared family phones are common) |
| S3 | Impersonating a caregiver/therapist (stealing an invite code) | 3 | Codes are 8 random characters, single use, role-bound, expire in 7 days, accept attempts rate limited; patient sees and can revoke every link; therapists need admin verification to write (✅) | A code shared in a family chat could be used by someone else in that chat: the patient sees the name in "Who can see my data" and can remove access |
| T1 | Tampering with uploaded metrics (fake progress, injected huge payloads) | 1 | Strict Pydantic schemas (`extra=forbid`), plausibility validators (finite numbers, magnitudes, timestamps), size caps (Caddy 4 MB + API), idempotent sync (✅) | A patient can still fake their own exercise numbers; therapists see them as self-reported practice, not clinical measures |
| T2 | CSRF | 1 | Origin check on unsafe methods + SameSite=Lax (✅, tested) | – |
| R1 | Repudiation of data access by staff | 3 | Audit log of member reads and changes; the patient reads it in the consent centre with names (✅) | Audit log is in the same database as the data (an admin with DB access could edit it) |
| I1 | Health data seen by a non-linked user or admin | 3 | Authorisation matrix tested for every route × role × relation (`test_authz_matrix.py`); admins have no health-data permissions; unknown/forbidden patient → 404 (no existence leak) (✅) | – |
| I2 | Video/audio leaking | 1, 2 | Never uploaded: there is no upload endpoint for media; CSP `connect-src 'self'` (no third-party origin can receive data from the page) (✅) | Malware on the device itself |
| I3 | Data sent to the LLM provider | 2 | Off by default; only with `ai_summary` consent; aggregated numbers only; emails/phones redacted from free text; provider chosen for no-training terms (ADR-0017) (✅) | Provider-side breach of aggregated numbers |
| I4 | Push notification content on a lock screen | 2 | Generic text, details only in the app (✅) | – |
| I5 | Shared device: another person sees the previous user's data | 1 | Sign-out clears the cached account; per-owner safety state; data export downloads to the device only on request (✅) | IndexedDB history of a guest stays on the device until cleared |
| I6 | Backups leaking | Server | `make backup` writes gzip dumps to `backups/` (git-ignored); the checklist requires encrypting them and keeping them off the machine (⚠️ procedural) | Dumps are not encrypted by the tool itself |
| D1 | Request floods / expensive endpoints | 1 | Rate limits: login, register, invites, LLM, and (Block 15) full export, CSV, PDF report, sync per user; body-size caps; PDF/LLM in the worker queue (✅) | No global per-IP throttle for anonymous GETs (static files are cheap) |
| D2 | Redis down disables rate limits | Server | Fails open with a log line; argon2 cost still bounds guessing (✅ documented) | Brief brute-force window while Redis is down |
| E1 | A caregiver gains therapist powers or a patient's data from another patient | 3 | Permissions come from the relation, not from client input; IDs are UUIDs; matrix tests (✅) | – |
| E2 | Supply-chain compromise of a dependency | Build | Lockfiles; pnpm blocks install scripts except an allow-list; `make security` audits npm (prod: 0 issues) and Python (0 issues); models pinned by SHA-256 (✅) | Dev-only advisories in `glob`/`minimatch` via `workbox-build` (build time, no untrusted input) |
| E3 | Secrets in the repository | Build | `.env` git-ignored; VAPID keys generated into the database; gitleaks over the full history (0 findings after a narrow allow-list for model checksums) (✅) | – |

## 4. Safety threats (not security, same rigour)

| Threat | Mitigation |
|---|---|
| False reassurance after a self-check | The app never prints "fine/normal"; the negative outcome says it cannot rule a stroke out and keeps 119 visible (tested in `e2e/safety.spec.ts`) |
| Emergency unreachable (fullscreen camera, offline, error) | Top-bar Emergency on every route (automated sweep over the router), an Emergency button on the camera stage, page works offline from the cached account (tested) |
| Red flag ignored, practice continues | Red flag in the symptom check stops at once, opens Emergency in stop mode, and closes movement practice for the day on this device; the server raises an urgent alert for the care team (tested) |
| Over-exertion | Pain ≥ 7 → no practice today; fatigue → lighter dose; rest prompt every 15 min of camera practice; standing exercises need a 4-item checklist |

## 5. Review cadence
Re-run `make security` and update this file when adding an endpoint that handles health data, a third party, or a new
kind of upload.
