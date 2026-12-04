# BLOCK 14 — Module M8: Progress, caregiver & therapist views, reports, alerts

Goal: make progress visible and actionable for each role, with consent-based sharing.

## Build
- **Patient**: home with today's plan (one big Start), streak, gentle "today vs first week" visuals, big simple charts,
  achievements that reward effort; everything readable at the largest text size.
- **Caregiver**: adherence calendar, trend cards per module, alert inbox (missed days, sudden drops, red-flag answers,
  face/speech change from baseline), LLM/template weekly summary; invite/link management.
- **Therapist**: patient list with triage indicators, programme builder (prescribe exercises, sets, reps, levels; versioned),
  session drill-down (per-rep metrics, quality flags, landmark replay), comparisons across weeks, notes.
- **Reports**: PDF (bilingual) and CSV exports; clinical-style layout with clear disclaimers and model versions.
- **Alerts engine** in the worker with configurable rules; notifications via in-app + Web Push (where supported); quiet hours.
- Charts accessible (text alternatives, data tables, colour-blind-safe palettes).

## Acceptance
- Role-based E2E: patient completes a session → caregiver sees it and an alert → therapist adjusts the programme →
  patient sees the new plan. All in Playwright.
- Exports validated (PDF opens, CSV schema documented).
Follow `prompts/_REPORT_FORMAT.md`.
