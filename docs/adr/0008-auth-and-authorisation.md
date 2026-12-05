# ADR-0008: Authentication, sessions and patient-granted authorisation

- Status: accepted
- Date: 2026-12-05

## Context
REGAIN stores health data (UU PDP No. 27/2022: specific personal data) for elderly patients who often share a phone
with family, and for caregivers and therapists who must see only the patients who invited them. The PWA is served by
Caddy on the same origin as the API (`https://localhost`, or a LAN IP on phones). Requirements from `CLAUDE.md` and
`docs/08_SAFETY_PRIVACY_ETHICS.md`: patient owns the data, access is patient-granted and revocable, consent before
upload, no silent failure, plain bilingual messages.

## Options considered
- **Session**: opaque server-side session in an HttpOnly cookie vs JWT in localStorage vs JWT in a cookie.
  JWTs cannot be revoked without a server lookup anyway (we need revocation on password change, logout, account
  deletion), and localStorage tokens are readable by any XSS. → opaque token, SHA-256 stored, HttpOnly + Secure +
  SameSite=Lax cookie; 30-day sliding expiry (elderly users should not be logged out of their own device).
- **CSRF**: SameSite=Lax alone leaves same-site subdomains and older browsers; synchroniser tokens add client
  complexity. → SameSite=Lax **plus** an Origin check on every unsafe method (must equal the request's Host, i.e. our own
  site, or a configured origin), plus JSON-only bodies (a cross-site form cannot send `application/json` without a
  CORS preflight). Tested (`test_cross_site_unsafe_requests_are_refused`, curl via Caddy → 403).
- **Password hashing**: argon2id (RFC 9106, OWASP first choice) vs bcrypt vs scrypt → argon2id via argon2-cffi,
  t=3, m=64 MiB, p=4; verification in a thread so the event loop is never blocked; dummy verify for unknown accounts
  (no enumeration by timing or message).
- **Password policy**: NIST SP 800-63B — minimum 8, maximum 128 characters, no composition rules (passphrases are
  easier for older users).
- **Login identifier**: email or Indonesian phone number (normalised to E.164 `+62…`, `0812…`/`62812…` accepted),
  because many older Indonesians use WhatsApp numbers, not email.
- **Bearer tokens**: login/register accept `transport: "bearer"` for scripts, load tests and a possible native shell;
  the PWA uses cookies (token never in JS).
- **Authorisation model**: RBAC only (role decides everything) vs ReBAC-lite (role + relation to the patient) →
  relation-based: `self`, `caregiver`, `therapist`, `therapist_unverified`, `admin`, `none`, computed per request from
  an active `CareLink`. The matrix lives in code (`app/core/authz.py`), `docs/api/AUTHZ.md` is generated from it, and
  every cell is tested against the real endpoints (21 permissions × 8 actors = 168 parametrised cases).
- **Admin**: full access vs no health data → admins manage accounts and the catalog but get 404 on every patient
  route (data minimisation; nobody "just looks").
- **Outsiders**: 403 vs 404 → 404 `patient_not_found` (existence is not revealed); 403 only for a linked member
  lacking a specific permission.
- **Rate limiting**: Redis fixed window: login 30/min/IP, 10 failures/15 min/account (then 429 with Retry-After),
  register 20/h/IP, invite-code attempts 10/15 min/user. Fails open (logged) if Redis is down: argon2 still bounds
  guessing, and locking every elderly user out during a cache restart is worse.
- **Invite codes**: 8 characters from an alphabet without look-alikes (no 0/O/1/I/L), shown `ABCD-EFGH`, ~2^39
  combinations, single-use, 7-day expiry, hash stored, role-checked (a therapist cannot use a caregiver code).
- **Therapist verification**: an admin verifies therapist accounts; until then they are read-only.

## Decision
As above. Consent is enforced server-side: uploads (`recordings.write`) need the patient's latest `cloud_sync`
consent to be granted; consents are append-only events (history kept). Every write and every member read of patient
data goes to `audit_log`, which the patient can read (`GET /patients/{id}/access-log`). Patients can export all their
data (`GET /patients/{id}/export`) and delete their account with all data (`DELETE /auth/me`).

## Evidence
`apps/api/tests/test_auth.py`, `test_authz_matrix.py` (every cell), `test_domain.py` (links lifecycle); manual check
through Caddy (`docs/progress/BLOCK_05.md`).

## Consequences
- Caregiver-created patient accounts (a family member setting up the account *for* the patient) are not supported
  yet: the patient registers on their own device (with help). Revisit in Block 06 onboarding.
- No email/SMS verification or password reset yet (needs a provider); planned with Block 15 (safety & privacy).
- Rate-limit counters are per IP; behind carrier-grade NAT many users share an IP, so the per-IP limits are generous
  and the per-account limit does the real work.
