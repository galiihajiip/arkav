# ADR-0019: Session safety, BE-FAST self-check, consent centre, security hardening

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0008 (authorisation), ADR-0009 (sync), ADR-0013 (face), ADR-0017 (adaptive plan)

## Context
Block 15 (M9) must make REGAIN safe to put in front of a stroke survivor and their family
(`docs/08_SAFETY_PRIVACY_ETHICS.md`): red flags stop a session and lead to 119, Emergency is reachable everywhere and
offline, a BE-FAST self-check never reassures falsely, consent is granular and withdrawable (UU No. 27/2022), and the
security review leaves no unexplained high or critical issue.

## Decisions

### 1. Symptom check as a route-level gate, not a modal after "Start"
The check runs **before the module screen mounts** (`SafetyGate` around the movement routes: exercise, games, mirror,
watch-imagine-do, daily activities, phone sensor, muscle sensor). Reason: fullscreen and camera start need the user's
tap on Start; a modal between Start and the camera would lose that gesture on iOS/Safari.
- **Questions** (one per screen, yes/no as two big buttons, pain as six faces 0–10 with numbers and words, fatigue as
  four faces): chest pain/shortness of breath → new weakness, numbness, facial droop or slurred speech → sudden dizziness
  or loss of balance → pain → fatigue. Red flags first, so an emergency needs one tap.
- **Rules** (`safety/safety.ts`, unit-tested): any red flag → stop (Emergency in stop mode, onset time recorded, urgent
  alert to the care team through the existing symptom-check → alert path, movement practice closed **for the day** on
  this device); pain ≥ 7 → no practice today (rest page; `high_pain` alert); fatigue "very tired" → rest; pain 4–6 or
  "tired" → a lighter dose (merged with the journal advice; the lighter one wins, never heavier).
- **Frequency:** once per 4 hours (morning and afternoon practice), so it does not nag before every game.
- **Override:** the day lock can be lifted only by confirming "a health worker has said I may practise today". Without
  it, a mis-tap would lock out practice until tomorrow; with a confirmation, the decision stays with a human.
- **Not gated:** face, speech and brain practice (seated, low exertion), and the therapist's calibration session (a
  clinician is present).
- **After practice** the result page asks pain (faces) and "anything new?" with the four red flags (incl. a fall). This
  replaces the old three-option "how does it feel" (`ex.feeling.*`), and maps to mirror therapy's comfort field.
- Pain faces are REGAIN's own emoji scale (0–10 in steps of 2), not the copyrighted Wong-Baker drawings.

### 2. Emergency page
Calling 119 stays the first element. Added: call the family (number from the new typed `emergency` profile details),
BE-FAST signs with an icon and a "listen" button each plus "read all", a card with **what to tell the 119 operator**
(name, age, address, signs ticked, onset time, earlier stroke and weaker side, blood thinner, notes) with read-aloud and
a large full-screen view, and a link to the self-check. Stop mode (`?stop=1&from=…&flags=…&signs=…`) shows the stop
banner, ticks the signs reported, and records the onset time if none in the last 6 hours. All data comes from the
cached account, so it works offline. Emergency is also a button on the fullscreen camera stage (the stage covers the
top bar) and the E2E sweep asserts the top-bar link on every declared route for guests and patients.

### 3. BE-FAST self-check (`#/cek-befast`)
Face (one smile), arms (both raised 10 s, drift), speech (say a sentence; the person or a companion judges the
recording), then balance, eyes, sudden severe headache as questions. Thresholds and evidence: `packages/vision/src/befast.ts`,
BENCHMARK_REPORT §14. Combination rule (`combineItem`):
- automated "concerning" and no known earlier weakness of that kind → concerning;
- known earlier weakness (from the profile's impairments) → ask "worse than usual?" (yes / not sure → concerning);
- not measurable (camera, light, skipped) → ask the person; never counted as "fine".

Any concerning item → Emergency in stop mode with the signs pre-ticked, and (with consent) a `befast` assessment that
raises the existing urgent alert. Otherwise the result says "this check did not find a clear sign; it cannot rule a
stroke out; if anything is sudden, getting worse, or you are unsure, call 119", with 119 still on screen. The words
"normal" and "fine" never appear (E2E asserts it). **Not chosen:** Whisper-based speech scoring (heavy first load in an
emergency; unreliable on dysarthric speech), a learned face classifier (source-biased data, §10).

### 4. Session time caps and standing exercises
Every 15 minutes of live camera practice the stage shows a rest prompt (rest 2 minutes with a countdown / finish for
today / continue a little); after 45 minutes in a day "finish" becomes the suggested choice. Counted per day and owner
in localStorage, so it works offline and across modules. Sit-to-stand now requires a four-item checklist (companion on
the weaker side, sturdy chair without wheels, dry clear floor, closed non-slip shoes) with fall-prevention tips.

### 5. Consent centre (`#/persetujuan`)
Per consent: plain explanation, "details" (what is sent, who sees it, how long), date given/withdrawn, never pre-ticked;
withdrawing asks for confirmation and says the consequence. "Video and sound" has **no switch** because nothing ever
uploads media: offering a toggle for a feature that does not exist would be a fake choice. Sharing with family and
therapists is per person (the care link itself): list with "remove access" and invites. Also: access history with names
(new `actor_name`), consent history (new `GET /patients/{id}/consents/history`), rights under UU PDP, download, delete.
Settings keeps a summary and a link, plus the new "Emergency details" form.

### 6. Security hardening
- Headers: CSP `connect-src 'self'` (every model and runtime is self-hosted; the two CDN origins were unused),
  `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, COOP/CORP same-origin, X-Frame-Options, explicit
  Permissions-Policy (camera, mic, motion sensors, serial, bluetooth), `Server` header removed. Checked by
  `scripts/check_headers.py`.
- Per-user rate limits on full export, CSV, PDF reports and sync/symptom uploads.
- `vitest` 3 → 4.1.12 (two critical `tinypool` advisories in dev tooling); all 356 unit tests pass unchanged.
- `make security` (gitleaks over history with a narrow allow-list for model checksums, npm and Python audits, live
  headers), `make backup` / `make restore` (verified into a scratch database).
- Threat model: `docs/security/THREAT_MODEL.md`; ASVS checklist with evidence: `docs/security/SECURITY_CHECKLIST.md`.

## Consequences
- E2E specs that are not about safety use `e2e/test.ts`, which sets `window.__REGAIN_SAFETY_CHECKED__` (a test hook in
  the same style as `__REGAIN_AUDIO_REPLAY__`); `e2e/safety.spec.ts` runs without it.
- Answer buttons keep the 450 ms tremor debounce across questions on purpose: a double tap must not answer two
  questions. Tests wait for the next question like a person would.
- Open: breached-password check (ASVS 2.1.7), encryption at rest beyond host disk encryption, encrypted backups; copy of
  the self-check still needs review by a clinician.
