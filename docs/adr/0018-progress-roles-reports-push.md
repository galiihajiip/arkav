# ADR-0018: Progress for every role, therapist triage and notes, PDF/CSV exports, alert rules with quiet hours, Web Push

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0008 (authorisation), ADR-0009 (sync), ADR-0017 (adaptive plan)

## Context
Block 14 makes progress visible and actionable per role, with consent-based sharing:
- **patient:** streak, "today vs first week", big charts, effort achievements;
- **caregiver:** adherence calendar, trend cards, alert inbox, weekly summary;
- **therapist:** triage, programme builder, drill-down, week comparisons, notes;
- **reports:** bilingual PDF and CSV;
- **alerts:** configurable rules with Web Push and quiet hours;
- **charts:** accessible.

## Decisions

### 1. One progress computation for all roles
`GET /patients/{id}/progress` (`services/progress.py`, pure `compute()`) returns:
- the streak (WIB days; today counts once practised; yesterday keeps it alive);
- a 35-day calendar;
- 8 ISO weeks with practised days vs the prescribed days per week, and repetitions per module;
- "first week vs the last 7 days" per exercise (mean repetitions, mean range where recorded);
- 10 achievements that reward effort only: first session, 3/7/14-day streaks, 100/500/1,000 movements, 3 modules
  tried, a full week, coming back after a break. **No achievement is a score**: elderly users should not feel judged.

Access follows `recordings.read`: patient, caregiver and therapist see the same numbers.

### 2. Charts
Plain SVG, no chart library (`components/charts.tsx`):
- **Text alternative:** a one-sentence summary as the figure caption, referenced by `aria-labelledby`.
- **Readable without colour:** values printed on bars, and a "show as a table" toggle with the same numbers.
- **Colour-blind-safe colours:** Okabe-Ito-based tokens `chart1…4` per theme, each ≥ 3:1 against the surface. The
  contrast test enforces this.
- **Calendar:** every day has a text label ("6 Des: berlatih, 12 gerakan") and practised days carry a tick, not just a
  colour.

### 3. Triage
The patient list is sorted red → amber → green, with reasons (`services/triage.py`):

| Level | Reasons |
|---|---|
| Red | Open urgent alert, or pain ≥ 7 in the last 2 days |
| Amber | Open warning, ≥ 3 days without practice, fewer than half the planned days, or repetitions down ≥ 40% week on week |
| Green | Otherwise |

It is explainable and deliberately simple, a sorting aid and not a clinical score.

### 4. Therapist notes
- New table `clinical_notes`.
- **Permissions:** `notes.read` for the patient and therapists; `notes.write` for therapists. Caregivers do not read
  clinical notes; the patient decides what to share.
- The authorisation matrix, its generated doc and the per-cell tests are updated.

### 5. Alert rules and quiet hours
- **Stored in** `profile.extra.alert_prefs`, set by the patient or therapist:
  - days without practice before an alert (1–14, default 3);
  - the repetition drop that counts as a sudden drop (20–80%, default 40%);
  - quiet hours in WIB (default 21:00–07:00).
- The worker's inactivity and drop rules read them.
- **During quiet hours non-urgent pushes are held** (the job is re-queued for when they end). **Urgent ones** (red flags,
  BE-FAST) **always go out.**
- **Rules already in place** (Blocks 05–12B) cover the listed alert types:
  - missed days (inactivity);
  - sudden drops (performance drop);
  - red-flag answers;
  - face change from the baseline;
  - high pain, low mood.
- **Not added:** a separate "speech change from baseline" alert. Speech results are personal trends without a validated
  change threshold (ADR-0014); it is listed as a follow-up.

### 6. Web Push
- **Stack:** standard Web Push with VAPID (`pywebpush` / `py-vapid` in the worker). The VAPID key pair comes from
  settings, or is generated once and kept in `app_secrets`.
- **Endpoints:** `GET /push/key`, `POST/DELETE /push/subscriptions` (HTTPS endpoints only). The service worker shows the
  notification and focuses the app on click.
- **Recipients:**
  - the patient;
  - linked therapists;
  - caregivers **only if the patient granted `caregiver_alerts`** (consent-based sharing).
- **Text:** deliberately generic ("Ada pemberitahuan baru"), so no health detail appears on a lock screen.
- **Expired subscriptions** (404/410) are deleted.
- **Not covered:** iOS delivers Web Push only to installed Home Screen apps (16.4+). Elsewhere the in-app alert inbox
  remains the channel.

### 7. Reports
**PDF:**
- ReportLab (BSD), core fonts, Indonesian or English.
- A clinical-style layout:
  - patient, period, generation time;
  - summary table, per exercise, symptoms, notices;
  - the plan adjustments of the period with their rule;
  - the model and exercise versions used;
  - the "not a diagnosis; compared with themself, not with norms" statement.
- Served from the existing report job (`409 report_not_ready` until built).

**CSV:**
- Three files: sessions, repetitions, symptoms.
- UTF-8 with a header row, UTC timestamps.
- Schema in `docs/api/CSV_SCHEMA.md`.

**Both:**
- Member downloads are written to the patient's access log.
- Tests parse the PDF (pypdf) and check every CSV row against the schema width.

## Consequences
- **New dependencies:** reportlab (BSD), pywebpush and py-vapid (MPL-2.0, used unmodified), pypdf (BSD, tests only).
- **Push delivery has not been tested against real browser push services:** that needs a real device (DEVICE_CHECKS).
  The server path is tested with a fake sender (recipients, consent, quiet hours, expired subscriptions).
- **Production needs** a real `REGAIN_VAPID_CONTACT` (mailto) and, ideally, fixed VAPID keys from the secret store.
