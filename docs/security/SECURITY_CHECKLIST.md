# Security checklist (OWASP ASVS 4.0.3, Level 1 + selected Level 2), Block 15

Each row: requirement → how REGAIN meets it → evidence (a test, a command, or a file). "Partial" and "No" rows are
listed honestly with the reason. Threats and residual risks: [THREAT_MODEL.md](THREAT_MODEL.md).

Run everything with `make security` (secrets scan, dependency audits, live headers). Results on 2026-12-06 are under
"Evidence run" at the end.

## V2 Authentication
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 2.1.1 | Passwords ≥ 8 characters | ✅ | `apps/api/app/schemas/auth.py` (`min_length=8`), `test_auth.py` |
| 2.1.7 | Check passwords against breached lists | ❌ | Not done: no offline list bundled yet. Planned: k-anonymity check on registration (Block 16/17 candidate) |
| 2.2.1 | Anti-automation on login | ✅ | Per-IP (30/min) and per-account (10 failures/15 min) limits: `test_failed_logins_are_rate_limited_per_account` |
| 2.4.1 | Passwords stored with an approved KDF | ✅ | argon2id (`core/security.py`, RFC 9106 low-memory profile) |
| 2.5.x | Password change re-authenticates and ends other sessions | ✅ | `test_password_change_signs_out_other_sessions` |
| 2.2.x | Same error for unknown user and wrong password | ✅ | `test_wrong_password_and_unknown_user_look_the_same` |

## V3 Session management
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 3.2.x | Random opaque tokens, only a hash stored | ✅ | `core/security.py`, ADR-0008 |
| 3.3.1 | Logout invalidates the session server-side | ✅ | `test_logout_revokes_the_token` |
| 3.4.1–3.4.3 | Cookie `Secure`, `HttpOnly`, `SameSite` | ✅ | `api/auth.py` (Secure via `cookie_secure`, HttpOnly, SameSite=Lax), `test_cookie_session_flow` |
| 3.3.2 | Absolute session lifetime | ✅ | 30 days (`session_ttl_days`); chosen for elderly users on a personal phone; see THREAT_MODEL S2 |

## V4 Access control
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 4.1.1–4.1.3 | Server-side, deny by default, least privilege | ✅ | `core/authz.py` matrix; every patient route `require(Perm.…)`; `docs/api/AUTHZ.md` (generated) |
| 4.2.1 | No IDOR | ✅ | `test_authz_matrix.py` (every route × role × relation); stranger/revoked → 404 |
| 4.3.1 | Admin cannot read health data | ✅ | `test_patient_list_shows_only_linked` (admin gets `[]`) |
| 4.2.2 | CSRF protection | ✅ | Origin check + SameSite: `test_cross_site_unsafe_requests_are_refused` |

## V5 Validation, sanitisation, encoding
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 5.1.x | Positive validation of all input | ✅ | Pydantic `Strict` (`extra=forbid`) on every body; metric plausibility validators; property tests `test_validators_property.py` |
| 5.1.x | Emergency details validated (Block 15) | ✅ | `EmergencyInfo` (phone 6–20 digits, lengths, enum): `test_emergency_details_are_typed_and_merged` |
| 5.2/5.3 | Output encoding, no HTML injection | ✅ | React escapes text; no `dangerouslySetInnerHTML` (`grep -r dangerouslySetInnerHTML apps/web/src` = 0); PDF puts user-supplied text (names) into ReportLab table cells as plain strings; only fixed labels go through Paragraph markup |
| 5.3.4 | Parameterised queries | ✅ | SQLAlchemy Core/ORM only, no string SQL |
| 13.1.x | Request size limits | ✅ | Caddy `request_body max_size 4MB` + API 413: `test_oversized_body_is_refused` |

## V7 Errors and logging
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 7.1.1 | No credentials or health values in logs | ✅ | structlog JSON with request id; validation errors never echo passwords: `test_cannot_self_register_as_admin_and_validation_never_echoes_password` |
| 7.2.x | Security-relevant events logged | ✅ | `audit_log` for member reads, consent changes, links, exports; visible to the patient (consent centre, `test_access_log_names_the_actor`) |
| 7.4.1 | Generic error responses | ✅ | Error body shape `{error:{code,message_key,request_id}}`: `test_error_body_shape_and_request_id` |

## V8 Data protection (UU PDP)
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 8.3.1 | Sensitive data only with consent, minimised | ✅ | No media upload endpoint; metrics only with `cloud_sync`: `test_sync_requires_cloud_sync_consent_and_withdrawal_blocks_it` |
| 8.3.2 | Access, portability | ✅ | `GET /patients/{id}/export` (JSON), CSV exports; consent centre "Download my data" |
| 8.3.2 | Erasure | ✅ | `DELETE /auth/me` cascades: `test_delete_account_erases_patient_data` |
| 8.3.x | Consent explicit, granular, withdrawable, with history | ✅ | Consent events append-only; history endpoint `test_consent_history_newest_first`; never pre-ticked (onboarding + consent centre) |
| 8.1.x | Data at rest encrypted | ⚠️ Partial | Database runs on the host's disk: deploy only on full-disk-encrypted hosts (documented); app-level field encryption not implemented |
| 8.2.x | Client storage | ✅ | No tokens in localStorage (cookie only); cached account cleared on sign-out |
| — | Backups | ✅/⚠️ | `make backup` / `make restore` (restore verified into a scratch DB: identical row counts for users, sessions, reps, alerts). Dumps must be encrypted and moved off the machine (procedure, not automated) |

## V9 Communications
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 9.1.1 | TLS for all traffic | ✅ | Caddy `tls internal` (local CA); HSTS `max-age=31536000` |

## V10 Malicious code / V14 Configuration
| ASVS | Requirement | Status | Evidence |
|---|---|---|---|
| 10.3.2 | Integrity of downloaded components | ✅ | Models pinned to commits and SHA-256 (`apps/web/scripts/prepare-assets.mjs`) |
| 14.2.1 | Dependencies without known vulnerabilities | ✅ | See evidence run |
| 14.3.x | No secrets in code | ✅ | gitleaks over all commits (see evidence run) |
| 14.4.x | Security headers | ✅ | CSP (`default-src 'self'`, `connect-src 'self'`, no `unsafe-eval`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`), HSTS, nosniff, X-Frame-Options DENY, COOP/CORP same-origin, Referrer-Policy, Permissions-Policy; no `Server` header. `scripts/check_headers.py` |
| 14.5.3 | CORS | ✅ | Same-origin only; no CORS headers emitted |

## Rate limits (V11 business logic / DoS)
| Endpoint | Limit | Since |
|---|---|---|
| Login | 30/min per IP; 10 failures/15 min per account | Block 05 |
| Register | 20/h per IP | Block 05 |
| Accept invite | 10/15 min per user | Block 05 |
| LLM coach | per user per hour | Block 13 |
| Full export | 10/h per user (`test_full_export_is_rate_limited_per_user`) | Block 15 |
| CSV export | 60/h per user | Block 15 |
| PDF report request | 20/h per user | Block 15 |
| Sync and symptom upload | 240/min per user | Block 15 |

## Evidence run (2026-12-06)
| Check | Result |
|---|---|
| `gitleaks git` (28 commits) | 4 findings, all SHA-256 model checksums in `prepare-assets.mjs` (false positives) → narrow allow-list in `.gitleaks.toml`; 0 after |
| `pnpm audit --prod` | 0 vulnerabilities |
| `pnpm audit` (dev) before | 2 critical (`tinypool` via `vitest` 3), 7 moderate |
| `pnpm audit` (dev) after upgrading `vitest` to 4.1.12 | 0 critical/high; 4 moderate in `glob`/`minimatch` via `vite-plugin-pwa` → `workbox-build`: build-time only, patterns are ours, no untrusted input. Accepted until workbox updates |
| `pip-audit -r apps/api/requirements.lock` | No known vulnerabilities |
| `scripts/check_headers.py https://localhost` | security headers OK (page and API) |
| API tests | 328 passed, 7 skipped (container run, docs not mounted) |
