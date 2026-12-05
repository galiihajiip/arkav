# Block 09 — Upper limb, posture & compensation (M2)

## Outcome
REGAIN now trains the arm, seated first. There are nine pose/arm exercises:
- shoulder abduction and flexion;
- elbow flexion and extension;
- forward and side reach;
- hand to mouth (drinking proxy);
- lifting an object;
- sit-to-stand, gated by a caregiver confirmation.

The exercises include:
- range of motion in degrees, symmetry against the healthy arm, and smoothness;
- per-repetition posture indicators for the therapist;
- optional, honestly labelled posture reminders;
- motion amplification for very weak arms;
- two arm games;
- optional example videos.

On real clips, the live engine counts "lifting an object" at 94% accuracy (rep MAE 0.06) and "extending the elbow" at
87% (MAE 0.13). Compensation reminders were benchmarked on TRSP: lean is detectable (AUC 0.95), but reminder
precision on stroke patients is low (0.20), so reminders are off by default.

## What was built / changed
- **`packages/vision`**:
  - Signals: `arm_elevation`, `hand_mouth`, `reach_side`, `hip_rise`, `hand_size`.
  - `compensation.ts`: CompensationMonitor and torso points.
  - `quality.ts`: PersonAnchor and `lost_person`.
  - Runner: per-rep `comp` indicators, `compCue` with 8 s cooldown, `amplify`, `anchor`, raw ROM (`romRaw`, degrees
    for angles).
  - `games.ts`: ReachPopGame.
  - 7 new exercise definitions (with `bestView`, `requiresCaregiver`, `compensation`, `unit`); `extend_elbow` v2.
  - `test/fixtures/exercises.snapshot.json` + `defs.test.ts` as the single source for the catalog.
  - Tests: compensation parity with Python (3 TRSP trials), signals, anchor, reach game; golden test extended to 4
    exercises with rep MAE.
- **`ml/bench`**:
  - `comp_monitor.py` (twin), `bm_comp_cues.py` (LOSO benchmark), `export_comp_parity.py`.
  - `export_golden_hand.py` now covers all 4 exercises.
- **API**:
  - Programme items gain `posture_cues` (default false) and `amplify` (1–3).
  - Catalog: 4 planned→live v2, 3 new v1, `extend_elbow` v2, games `game_pop` and `game_balloon`; built from the engine
    snapshot.
  - Contract test compares the latest live version of every exercise to the engine.
- **Web**:
  - Exercise setup: groups, camera-position choice, side-view advice, caregiver gate, options (posture reminders, boost,
    healthy-arm recording), example video.
  - Stage: healthy-arm phase, boost badge, posture reminder, lost-person hint.
  - Results: symmetry.
  - Games: Pop the Bubbles, Raise the Balloon, movement boost.
  - Programme editor: per-item reminders and boost; home plan passes them to the exercise.
  - `components/Exemplar.tsx`; 49 new strings (558 keys).
- **E2E**:
  - Second fake camera: seated upper-body dataset clip, faces blurred by the dataset.
  - `e2e/arm.spec.ts`: seated elbow extension (posture measured, boost recorded, degrees and posture synced),
    Raise the Balloon, seated framing on phone portrait, phone landscape and laptop.
- **Tooling**: `make exemplars` (local only).
- **Docs**:
  - ADR-0012.
  - Model card `MODEL_CARDS/compensation_cues.md`.
  - BENCHMARK_REPORT §9.
  - LICENSES (dataset terms and what is or is not distributed).
  - SCREENS, DEVICE_CHECKS, CREDITS, CLAUDE.md (how to change exercises).

## Decisions
[ADR-0012](../adr/0012-upper-limb-and-compensation.md):
- the `hand_size` depth signal;
- posture reminders off by default, with rotation never shown from the front, and indicators always recorded for the
  therapist;
- the person anchor;
- motion amplification as a labelled training aid that never changes metrics;
- seated-first with a caregiver gate;
- catalog = engine snapshot.

## Verification
| Check | Result |
|---|---|
| `make test` | API 244 passed, 2 skipped (container); **246/246** with the repo mounted; coverage 96%. Vision **58/58**; api-client 4/4; ui-tokens 62/62; i18n 6/6 + 558 keys; web 57/57 |
| `make lint` | clean (after formatting two long lines) |
| Golden (per-subject calibration, real clips) | Lift object MAE **0.057**, acc **0.943**. Extend elbow MAE **0.126**, acc **0.874** (was 0.512 with hand height). Open hand 0.864, lift wrist 0.868 |
| Compensation cues, TRSP, LOSO | Lean AUC 0.95, P/R patients 0.20/0.34, healthy 0.56/0.76. Hiking AUC 0.74, patients P 0.06. Rotation AUC 0.54 (off) |
| Python ↔ TS parity | Identical cues frame by frame on 3 TRSP trials |
| Playwright on a clean `make up` | **75 passed, 0 failed**, twice in a row (incl. 5 new arm tests) |
| Lighthouse | 100 / 100 on all 18 runs |

Bugs found and fixed:
- **Elbow extension undetectable in close-up** (specificity 0.10): replaced by `hand_size`.
- **Pose locked onto a hanging cloth** in the browser: person anchor added; reproduced in Python (full model wrong in
  6% of frames, lite 52%).
- **Kinect TRSP coordinates are body-centred**, so the first projection was meaningless. The camera geometry was
  derived from lean trials (z drops 0.5–0.8 m) before benchmarking.
- **The boost badge was hidden by the demo badge**: both now show.

## Known issues / risks / skipped items
- **Posture reminders are not good enough for patients yet** (precision 0.20 for lean, 0.06 for hiking). They are opt-in
  and described as a trial. Validation with patients and phone cameras, and a personal model from therapist labels
  (Block 12B), are needed.
- **Rotation is not measurable from a front camera.** It is never shown; a side camera would be required.
- **Sit-to-stand and the Pop game are not covered by video E2E.** There is no suitable dataset clip; they are in the
  device checks. Trace-the-path (an optional third game) was not built.
- **The heavy pose model** is always right on the side-view clip but costs 3×. Offering it on fast GPUs is a follow-up.
- **The upper-body E2E clip is a side view.** Front-view seated framing on real phones is a device check.
- **Example videos** are local only until the dataset licence is confirmed.

## Next steps & what the team needs to decide
- **Team**: confirm the exercise-video dataset licence (example videos, fixtures) and check TRSP redistribution terms
  for the small parity fixture.
- **Therapist**: are reminders "off by default" acceptable? Should any be on for patients after a clinic check? Are the
  boost levels sensible?
- **Teammate with a phone**: the new arm rows in `docs/ui/DEVICE_CHECKS.md`, especially "a coat behind you".
- **Next block**: Block 10 (face module: asymmetry check against a personal baseline, facial exercises).
