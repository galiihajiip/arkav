# ADR-0011: Hand module (M1): metrics, healthy-hand reference, games, therapist replay

- Status: accepted
- Date: 2026-12-05

## Context
A weak, stiff, possibly trembling hand must be trained at home with a phone or laptop camera. The block asks for:
- six exercises and a functional task proxy;
- per-finger feedback against the healthy hand, shown as a picture;
- per-rep metrics for the therapist (ROM, hold, smoothness, tremor, speed, match);
- two adaptive games;
- therapist prescription, per-rep review and landmark replay;
- golden tests on real videos.

## Decisions
| Topic | Options | Decision | Evidence |
|---|---|---|---|
| Finger state | Fingertip distance only (hand_ai); **joint-angle curl per finger** (neuros-rehab) | Curl from joint angles: 0 = straight, 1 = bent, with the thumb's own range. It is scale- and position-free. Spread, pinch and opposition are palm-scaled distances (hand_ai). 2D landmarks, matching the engine. | `test/hand.test.ts` (scale invariance, touched finger) |
| Healthy-hand reference | Single snapshot; **3 takes, robust maximum, mean** (rehab-glove-trainer) | Three 3 s takes. Each take keeps the 90th percentile per finger; the reference is the mean. Takes count only tracked time and restart after a gap. A real bug was found: wall-clock timing failed when the AI restarted on CPU. The reference is stored on the device and synced as a `healthy_ref` calibration. | E2E `hand.spec.ts` |
| Per-finger feedback | Numbers; **picture** | `HandDiagram`: fingers fill up toward the healthy-hand opening, with a ✓ at the goal (not colour only). Uses the best opening per finger within each repetition, not the frame at the rep event, which is back at rest: the first version reported 31% instead of 100% on the test video. Numbers go to the therapist view. | Screenshots, E2E |
| Smoothness | SPARC; **LDLJ** | Log dimensionless jerk on the calibrated, smoothed signal. Bands calibrated on synthetic signals: ideal ≈ −6.6 at 15–30 fps and 1.5–4 s; stepped or oscillating −11 to −19. So smooth > −8, ok > −11, jerky ≤ −11. Shown as words, compared within a person. | Unit tests |
| Tremor | Spectral 4–12 Hz; **raw − smoothed RMS** | Webcam rates (15–30 fps) cannot resolve a tremor band reliably. The residual RMS is a practice indicator, explicitly not a clinical measurement. | Unit tests |
| New exercises | — | Finger spread, thumb opposition (the runner reports which fingertip was reached; index → little finger sequence with voice), pinch & hold (dwell = 3 s hold), finger tapping (rate and CV of inter-tap intervals). Fist open/close and wrist lift already existed. Catalog **v2** supersedes the planned v1 entries; versions are immutable. | API contract test (catalog = engine) |
| Games | Port telerehab Butterfly Garden as is; **original engines + visuals** | Pure engines in `packages/vision/src/games.ts`. **Bloom**: open past the level's target and hold. **Catch**: reach, pinch to grab, carry, open over the flower (reach–grasp–release functional proxy), with EMA cursor tremor damping and pinch hysteresis (Therapeutic-Hand-Rehab-Game). Three levels; 5-round window, ≥ 80% success → up, ≤ 40% → down. Results are saved as sessions (`game_bloom`, `game_catch`). | Unit tests, E2E (Bloom) |
| Handedness | Trust MediaPipe's label; **user-confirmed side** | The person chooses the trained hand in setup; the label only picks between two visible hands. | — |
| Therapist replay | Video; per-rep features only; **downsampled landmark trace** | At most 10 fps and 90 s, integer coordinates × 1000, the exercised hand only. Stored on `exercise_attempts.trace` (deferred JSONB, `none_as_null` so a newer copy without a trace keeps the stored one). Served by `GET /attempts/{id}/trace` (recordings.read). Derived data under the `cloud_sync` consent, never video. | API tests, E2E (replay plays) |
| Prescription | — | Therapist programme editor on the patient page: live exercises and games, with sets, reps, level and days per week. A new version is saved each time, pinned to the latest catalog version. | E2E |

## Golden test on real recordings (acceptance)
The live `ExerciseRunner` runs on 241 public exercise-video clips. Each clip is calibrated from the same subject's
*other* complete clips (p5/p95), with no leakage. "Complete" means the state machine reached the target with dwell.

| Exercise | Clips evaluated | Accuracy | Balanced accuracy | Sensitivity | Specificity |
|---|---|---|---|---|---|
| Opening the hand | 110 / 120 | 0.864 | 0.850 | 1.000 | 0.700 |
| Lifting the wrist | 121 / 121 | 0.868 | 0.867 | 0.783 | 0.951 |

Raw rows: `docs/benchmark/results/golden_hand_block08.json`.
- The 10 uncovered clips belong to subjects with no other complete clip to calibrate from.
- These subjects are healthy volunteers simulating incomplete movement (see BENCHMARK_REPORT §2 for the dataset caveats).

## Consequences
- Fingers measured in 2D are less accurate when the palm turns away from the camera. The framing assistant asks for
  the hand flat toward the camera, and this is a known limit.
- The thumb-opposition and pinch games cannot be tested with the dataset video (an open/close loop). They are covered
  by unit tests, and real-hand checks were added to `docs/ui/DEVICE_CHECKS.md`.
