# BLOCK 10 — Module M3: Face (asymmetry check + facial exercises)

Goal: (1) a quick, honest **facial asymmetry check** with a personal baseline, feeding the BE-FAST safety path; and
(2) **facial rehabilitation exercises** with mirror feedback and symmetry scoring.
Harvest: Facial-Stroke-Recognition / StrokeCare AI (quality guard, IOD normalisation, mid-sagittal alignment, asymmetry
features, SHAP, baseline tracking, BE-FAST flow), stroke-detection (person-level splits), FP-codebase (LOSO, mesh
representation), neuros-rehab (smile/kiss/open-wide/lips-to-side, healthy side sets the target). Use Block 03 winners.

## Build
- Guided check: neutral, raise eyebrows, close eyes tightly, big smile/show teeth, puff cheeks, pucker. Each captured when
  stable and good quality (lighting, blur, head pose, one face). Works with glasses and hijab; test it.
- Features: left/right asymmetry indices per region (brow, eye, mouth corner, nasolabial), from landmarks and/or blendshapes,
  normalised for head pose and face size; per-user baseline distribution; change-from-baseline score with uncertainty.
- Output to the user: plain-language, non-diagnostic result; if a sudden large change is detected, route to the BE-FAST
  screen (Block 15) with "call 119" guidance. Never say "normal" or "no stroke".
- Exercises: mirror view with a symmetry meter per movement; target = the user's healthier side; reps and holds; gentle
  progression.
- Explainability for therapists: which regions drove the asymmetry index (overlay lines, SHAP or simpler attribution).
- Privacy: no face images leave the device unless explicitly consented.

## Acceptance
- Subject-independent metrics from Block 03 reproduced in the module's offline test; model card published.
- Quality-guard tests (dim light, tilted head, two faces, partial occlusion) return the right hint.
- E2E: face check + one face exercise on the fake camera; result screen in ID and EN; escalation path covered by a test.
Follow `prompts/_REPORT_FORMAT.md`.
