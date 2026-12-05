# Block 10 — Face module (M3): asymmetry check against a personal baseline, facial exercises

## Outcome
REGAIN now has a face module (`#/wajah`):
- **Face check.** Six guided expressions are compared with **the person's own** earlier checks. The result is one of:
  - "starting point";
  - "similar";
  - "a small difference" (with a BE-FAST link);
  - "very different" (Call 119 as the main button, the BE-FAST guide, and an urgent alert for the care team).

  The result never says "normal" and always says it is not a diagnosis.
- **Face exercises.** There are five movements (smile, eyebrows, close the eyes, puff the cheeks, lips to the side).
  Each has a mirror view, a short self-calibration, rep counting and a symmetry meter (weaker side ÷ stronger side),
  synced per rep.

BM-FACE-1 showed that a population "stroke face" score is not supported by public data: image properties alone separate
the classes with AUC 0.857. REGAIN therefore compares each person with their own baseline (ADR-0013).

## What was built / changed
- **`packages/vision`**:
  - `face.ts`:
    - eye-aligned, IOD-scaled features;
    - quality guard (no face, several faces, covered or out of frame, turned, tilted, dark, blurry);
    - `EXPRESSIONS`, `summariseCapture`, `compareToBaseline` (z-scores with noise floors, `much_different` needs size
      and consistency);
    - `FACE_MOVES` (versioned) and `FaceExerciseRunner`.
  - `Frame.face`.
  - Tests: TS ↔ Python parity on 6 photos, every quality issue, baseline levels, exercises; `face_moves.snapshot.json`.
- **`ml/bench`**:
  - `face_features.py` (twin);
  - `bm_face1.py` (pseudo-subjects with dHash and union-find; random vs grouped CV; source-bias controls);
  - `export_face_parity.py`.
- **API**:
  - `AlertKind.face_change`, migration 0004;
  - a `much_different` face assessment raises an urgent alert;
  - catalog: 4 face exercises planned v1 → live v2, plus `face_lips_side` v1, built from the engine snapshot;
  - contract test: catalog = `FACE_MOVES`;
  - tests for the alert and the catalog.
- **Web**:
  - `screens/Face.tsx`: menu, check, result, exercise setup, stage, done;
  - `camera/useImageStats.ts` (brightness and sharpness);
  - Face Landmarker with blendshapes in the worker (`face_landmarker.task` pinned by SHA-256);
  - face overlay;
  - a Face card on Home; face items in a programme open the face screen;
  - 77 new strings in ID and EN (635 keys).
- **E2E**: `e2e/face.spec.ts` replays recorded landmark numbers (no images) through the real app:
  - the first check;
  - a repeat in English that is "similar" and never says "normal";
  - escalation against a seeded baseline (119, BE-FAST, urgent `face_change` alert, baseline not polluted);
  - the smile exercise with a weaker right side (symmetry 0.7 per rep, version 2 synced).
  - `#/wajah` is added to the a11y matrix and Lighthouse.
- **Docs**:
  - ADR-0013;
  - `MODEL_CARDS/face_asymmetry.md`;
  - BENCHMARK_REPORT §10 (BM-FACE-1 moved out of "not done");
  - SCREENS, DEVICE_CHECKS (5 face rows), CREDITS, LICENSES (the Kaggle CC BY-SA set; the fixture holds numbers only).

## Decisions
[ADR-0013](../adr/0013-face-module.md):
- personal baseline, never a population score;
- escalation only for a large, consistent change;
- the baseline never learns from a changed face;
- the face menu always shows "Sudden facial droop? Call 119";
- images never stored or sent;
- face exercise definitions are snapshotted like the others.

## Verification
| Check | Result |
|---|---|
| `make test` | API **245 passed**, 3 skipped (container: no `packages/`). The 3 contract tests pass with the repo mounted (17/17 contract + domain). Vision **82/82**; api-client 4/4; ui-tokens 62/62; i18n 6/6 + **635 keys**; web 57/57 |
| `make lint` | clean |
| BM-FACE-1 | Group 5-fold AUC 0.954 (random 0.957); rule 0.787; `mouth_v` 0.919, `bs_frown` 0.916; **image properties only 0.857** (source bias); yaw 0.364 |
| Python ↔ TS parity | identical features on 6 photos |
| Migration on the running stack | `alembic_version` 0004; the `alert_kind` CHECK includes `face_change` |
| Playwright on a clean `make up` | First full run: 77 passed, **1 failed** (arm elbow extension, 0 reps in 2.4 min while the face tests loaded the CPU in parallel). The arm spec alone passed 5/5, both camera projects in parallel passed 14/14, then two full runs passed **78/78** in a row (8 intended skips: perf opt-in, device-specific) |
| Lighthouse | 100 / 100 on all **20** runs (incl. `#/wajah`) |

## Known issues / risks / skipped items
- **The face check is not validated on real people over time.** BM-FACE-1 shows which features carry asymmetry, not
  how well a change is caught. Consented repeat recordings are needed: five good days, then a simulated droop.
- **Glasses, headscarves, beards, dark skin in low light, phone cameras**: untested. These are device checks.
- **E2E uses landmark replay**, not a camera image of a face: the MediaPipe face model in the browser is exercised (it
  loads and runs) but its output on a real face is not.
- **Arm E2E is load-sensitive.** It failed once when it ran next to the 1.7-minute face check. It is not reproduced in 3
  later runs. If it recurs, run the two camera projects one after the other.
- **Blendshapes may be weak on an existing palsy.** The check falls back after 7 s and marks the expression "unclear".

## Next steps & what the team needs to decide
- **Team**: record consented face sessions (several days, glasses/hijab, a simulated droop) for a real validation, and
  confirm the CC BY-SA attribution in the fixture is enough.
- **Therapist**: are the five facial movements and the "very different" wording right? Should the therapist see the
  face-check history (currently assessments + alert)?
- **Teammate with a phone**: the face rows in `docs/ui/DEVICE_CHECKS.md`.
- **Next block**: Block 11 (speech module).
