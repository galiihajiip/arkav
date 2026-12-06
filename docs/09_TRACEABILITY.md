# 09 — Traceability: PRD → blocks → evidence

| PRD module / requirement | Priority | Built in | Verified by |
|---|---|---|---|
| M0 Onboarding, permissions, device check, baseline | P0 | 06, 05 | Journey 1 (Block 16) |
| M1 Hand & finger | P0 | 07, 08 | Golden video tests, Journey 1–2 |
| M2 Upper limb & compensation cues | P0 | 07, 09 | Golden video tests, TRSP LOSO report |
| M3 Face asymmetry check | P0 | 07, 10 | BM-FACE-1, quality-guard tests, escalation test |
| M3 Face exercises | P1 | 10 | E2E face exercise |
| M4 Speech basic (acoustic metrics, read-aloud) | P0 | 11 | Metric unit tests vs Praat, E2E speech |
| M4 Dysarthria score / ASR intelligibility | P1 | 03, 11 | BM-SPEECH-1/2, model card |
| M5 Cognition games | P1 | 12 | `packages/cognition` unit tests (scoring, staircase, left/right, daily-task prerequisites, Stroop); `e2e/cognition.spec.ts` (full ID session synced, Stroop EN, largest text on a phone, left-miss anchor) |
| M6 Mirror therapy & action observation | P1 | 12 | `test/mirror.test.ts` (seam, orientation, cover crop, session), `e2e/mirror.spec.ts` (pixel reflection check both sides, fps ≥ 20 headless), BM-AOT-1, `e2e/observe.spec.ts` |
| M11 Therapist-calibrated personal models | P0 | 03, 07, 12B | BM-PERS-1 + BM-PERS webcam reproduced in `packages/vision/test/personalLoop.test.ts` (app code = scikit-learn ±0.001; blend gate; abstain; explain; drift; review order); `e2e/personal.spec.ts` (therapist calibration with live labels → model v1 → patient scored/abstained → review queue with replay → retrain v2); API `test_reps_listing_review_queue_and_training_set` |
| M12 ADL tasks with real objects | P1 | 12B | BM-OBJ-1 (detector choice); `packages/vision/test/adl.test.ts` (VR-AOT Move Can golden sequence: 2 moves, phases; synthetic cup and spoon); `e2e/adl.spec.ts` (avatar fake camera: object found or marked, phases, 2 moves synced; cup task gate and run). Team cup recording still to do |
| M13 AAC, reminders, function tests, phone sensor, EMG sim, journal, swallowing/walking | P1/P2 | 12B | `packages/vision/test/tools.test.ts` (motion reps, blocks/pegs, pinch); `apps/web/tests/tools.test.ts` (AAC, reminders, weak-hand score, journal advice, EMG); API mood / low-mood alert / weak_hand / profile merge tests; `e2e/tools.spec.ts`; a11y on every new route |
| M4 Target-phrase speech scoring ("aku sayang kamu") | P0 | 03, 11 | BM-PHRASE-1, E2E speech |
| M7 Adaptive programme (rules) | P0 | 13 | `apps/api/tests/test_adaptive.py` (decision table R1–R8 row by row; prescription ceiling property over a grid); `test_coach.py::test_adaptive_plan_endpoint` (start, rest after pain 8, step-up after 3 good days, stable within a day); `e2e/coach.spec.ts` (Home reasons, rest day) |
| M7 Voice coach | P0 | 13 | `apps/web/tests/tools.test.ts` (milestones, no repeated variant, idle prompt, every key in ID/EN); camera E2E specs speak through it |
| M7 LLM coach & summaries | P1 | 13 | `docs/benchmark/LLM_EVAL.md` (dev 56/56, safety 37/37; held-out v1 20/20 after broadening; held-out v2 8/24, safety 3/16 rules-only, 10/10 missed emergencies still told "call 119"); `test_coach.py` (output filter, fallbacks, budget, number guard, consent gate, endpoints, provider with a fake client); `e2e/coach.spec.ts` (Ask: emergency/education/clinician; weekly summary). Live LLM evaluation not run (no credentials) |
| M8 Progress, caregiver, therapist, reports, alerts | P0 | 05, 14 | `e2e/roles.spec.ts` (patient session with the fake camera and strong pain → caregiver sees session, calendar, trend, alert → therapist triage red, note, PDF + CSV, programme change → patient sees new plan, streak, note, achievement); `e2e/progress.spec.ts` (charts with table view, calendar labels, achievements, axe dark/contrast at the largest text, caregiver trends); API `test_progress.py`, `test_triage.py`, `test_care_m8.py` (notes authz, alert prefs → inactivity rule, quiet hours, push recipients/consent/held/urgent/expired, PDF text in ID/EN, CSV schema); authz matrix incl. `notes.*` |
| M9 Safety, BE-FAST, consent, privacy | P0 | 15 | `e2e/safety.spec.ts` (red flag → stop → alert → day lock; pain → rest; stage Emergency; Emergency on every route; offline operator card; self-check escalation and no reassurance); golden journey 4; `apps/web/tests/safety.test.ts`; `packages/vision/test/befast.test.ts`; API `test_safety.py`; `docs/security/THREAT_MODEL.md`, `SECURITY_CHECKLIST.md`, `make security` |
| M10 PWA, offline, a11y, i18n, themes, fullscreen camera | P0 | 06, 16 | `a11y.spec.ts`, `layout.spec.ts`, golden journeys 1–6 in ID-light-smallest and EN-dark-largest (3 green runs in a row), `chaos.spec.ts`, `engines.spec.ts` (Firefox, WebKit), bundle budget; real devices: `docs/qa/DEVICE_MATRIX.md` (not filled yet) |
| M10 Docker one-command stack | P0 | 04 | Fresh-clone `make up` check |
| Model choice by evidence | P0 | 01, 02, 03 | BENCHMARK_REPORT, ADRs, model cards |
| Licence compliance | P0 | 02 | LICENSES.md, CREDITS.md |
| Competition: preliminary material | P0 | 01, 03, 17 | `docs/preliminary/` (PROPOSAL_DRAFT, LEAN_CANVAS + brief .docx, WIREFRAMES, AI_IMPLEMENTATION, PROBLEM_FACTS) |
| Demo mode, presenter path, sample camera | P0 | 17 | `e2e/demo.spec.ts` (against `make demo`), API `test_demo.py`, `docs/demo/DEMO_SCRIPT.md` |
| UI/UX hand-off | P0 | 17 | `docs/ui/HANDOFF.md`, `docs/ui/tokens.studio.json`, `docs/ui/uiux_brief/` |
| Competition: Hacking Day rebuild | P0 | 17 | `docs/final/HACKING_DAY_PLAYBOOK.md`, `docs/final/PITCH_OUTLINE.md` |
