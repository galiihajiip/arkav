# Block 14 — Progress, caregiver & therapist views, reports, alerts (M8)

## Outcome
Every role now sees the same progress, explained for them:
- **Patient:** a streak and effort achievements on Home, and big weekly charts, a practice calendar and "first week vs
  this week" on the Progress screen.
- **Caregiver:** an adherence calendar, trend cards per module, the alert inbox and the weekly summary.
- **Therapist:** a triage-sorted patient list with reasons, notes, a 4-week PDF report (Indonesian or English) and CSV
  exports, and per-patient alert rules with quiet hours.

Alerts can now reach phones through Web Push:
- generic text only;
- caregivers only with the patient's consent;
- non-urgent notices held during quiet hours.

The acceptance journey passes in Playwright with the fake camera: the patient's session reaches the caregiver with an
alert, then the therapist's programme change reaches the patient.

## What was built / changed (paths)

### API
- `services/progress.py`: pure `compute()` and loader. Endpoint `GET /patients/{id}/progress`.
- `services/triage.py`; the patient list now carries the triage level, reasons and 7-day numbers, sorted by urgency.
- `models/care.py`, migration `0007`: `clinical_notes`, `push_subscriptions`, `app_secrets`.
- New permissions `notes.read` (patient, therapist) and `notes.write` (therapist). `docs/api/AUTHZ.md` regenerated.
- `api/progress.py` endpoints:
  - notes: `GET/POST /patients/{id}/notes`;
  - alert rules: `GET/PUT /patients/{id}/alert-prefs`;
  - push: `GET /push/key`, `POST/DELETE /push/subscriptions`;
  - exports: `GET /reports/{id}/pdf?lang=` and `GET /patients/{id}/export.csv?kind=`.
- `services/alert_prefs.py`: rules and quiet hours. The worker's inactivity and drop rules use them.
- `services/push.py` and worker job `notify_alert`: enqueued when an alert is created; re-queued after quiet hours.
- `services/pdf.py`: ReportLab.
- New error `report_not_ready`.
- Dependencies: reportlab, pywebpush (MPL-2.0), pypdf (tests); lock updated.

### Web
- `components/charts.tsx`: `BarChart` (summary, values, table toggle) and `CalendarGrid`.
- Chart tokens `chart1…4` in `packages/ui-tokens` (contrast-tested).
- `screens/ProgressViews.tsx`:
  - `StreakCard`, `ProgressBody`, `AchievementsCard`;
  - `MemberProgress` (calendar, trend cards, module chart, compare table);
  - `NotesCard`, `ExportsCard`, `AlertPrefsCard`, `TriageBadge`.
- `pwa/push.ts`; service worker `push` and `notificationclick` handlers.
- Settings: notifications and notice rules.
- 97 new strings (1,504 keys × 2).

### Tests
- API: `test_progress.py`, `test_triage.py`, `test_care_m8.py`; the authz matrix covers `notes.*`.
- E2E: `e2e/roles.spec.ts` (camera-chromium) and `e2e/progress.spec.ts`.

### Docs
- ADR-0018.
- `docs/api/CSV_SCHEMA.md`.
- CREDITS, LICENSES, TRACEABILITY, SCREENS, DEVICE_CHECKS (+5 rows), CLAUDE.md.

## Decisions
See [ADR-0018](../adr/0018-progress-roles-reports-push.md). In short:
- **One progress computation for all roles.**
- **Achievements reward effort**, never scores.
- **Charts readable without colour:** summary sentence, values, table view, Okabe-Ito tokens.
- **Triage is a simple explainable sort**, not a clinical score.
- **Notes are not shown to caregivers.**
- **Push text is generic.** Caregivers get push only with consent. Urgent alerts ignore quiet hours.
- **PDF via ReportLab**, with the "not a diagnosis" statement and the model versions.

## Verification
- **Unit and API tests (`make test`):**
  - API **321 passed**, 7 skipped (contract tests). With the repo mounted: **328 passed, 0 skipped**. Coverage 94%.
  - New API tests:
    - progress: streak, calendar and weeks, first vs last week, achievements;
    - triage: 7 cases;
    - notes: therapist writes, patient reads, caregiver 403;
    - alert rules: drive the inactivity rule; 422 on invalid values; quiet hours, including the window across midnight;
    - push: VAPID key stable; HTTPS-only subscriptions; recipients (caregiver only with consent); generic text; held
      during quiet hours; urgent sent at night; expired subscription removed;
    - triage-sorted list;
    - PDF in ID and EN parsed with pypdf (title, disclaimer, exercise); 409 before the report is built; CSV widths
      match the schema; 404 for strangers;
    - the authz matrix including `notes.*`.
  - Web 71; vision 128; cognition 17; speech 37; api-client 4; ui-tokens **74** (includes the chart colour contrast
    checks); i18n 6 + check **1,504 keys × 2**. All passed.
- **Lint:** clean.
- **E2E, new specs:**
  - `roles.spec.ts`: the acceptance journey, fake camera, 44 s:
    1. the patient practises and reports strong pain → high-pain alert;
    2. the caregiver sees the alert, the calendar tick, the trend card and the session;
    3. the verified therapist sees red triage with "nyeri tinggi", writes a note, makes the PDF (`%PDF-`,
       `application/pdf`) and the CSV (header), and adds an exercise;
    4. the patient sees the new plan item, streak 1, the note and an earned achievement.
  - `progress.spec.ts` (desktop, tablet, phone WebKit): weekly chart and table toggle; 35 labelled calendar days;
    achievements; axe at the largest text in dark and high-contrast; the caregiver's trend cards, module chart and
    compare table in English dark mode.
- **Full Playwright suite (`make e2e`), two runs:**
  - run 1: **123 passed, 1 failed**: the AAC "board copy in the profile" check on the tablet. The cause was real: the
    test reloads right after an edit, and the reload cancelled the in-flight save. It would happen to a user closing
    the app.
    - Fix: the board is marked "not yet sent" on the device, sent with `keepalive`, and re-sent on the next opening.
    - That test then passed 12/12 (4 repeats × 3 projects).
  - run 2: **124 passed, 0 failed** (18 intended skips).
- **Lighthouse:** accessibility 100 and best practices 100 on **42/42** runs.

## Known issues / risks / skipped items
- **Web Push is not tested against real push services.** The server path is tested with a fake sender. Real
  Android/iPhone delivery is in DEVICE_CHECKS. iOS needs the app installed to the Home Screen.
- **No "speech change from baseline" alert:** there is no validated change threshold for the personal speech trends
  yet. The other listed alert types exist: missed days, sudden drop, red flags, face change, high pain, low mood.
- **PDF uses core fonts** (Latin only), which is fine for Indonesian and English. A logo and charts in the PDF are not
  done.
- **Triage thresholds and achievement definitions** are design choices for therapist and caregiver review.

## Next steps & what the team needs to decide
- **Device checks:** push on Android and an installed iPhone; PDF printing; CSV in Excel / Google Sheets.
- **Production:** set `REGAIN_VAPID_CONTACT` and fixed VAPID keys.
- **Review:** the triage reasons and achievements with a therapist and two caregivers.
- **Decide** whether caregivers should see therapist notes (now: no).
- **Next block:** 15 (safety & privacy).
