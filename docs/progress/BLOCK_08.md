# Block 08 — Hand module (M1)

## Outcome
REGAIN now has a complete home hand-rehab path:
- **Six hand exercises**: open/close, wrist lift, finger spread, thumb to each fingertip, pinch & hold, finger tapping.
- **Healthy-hand reference**: the healthy hand is recorded first, and the affected hand is shown as a picture whose
  fingers fill up toward it.
- **Per-rep metrics for the therapist**: ROM, hold, smoothness (LDLJ), tremor estimate, speed, match and touched finger.
- **Two adaptive games**: "Bunga Mekar", and "Tangkap Kupu-kupu" (reach–grasp–release proxy).
- **Therapist tools**: prescription editor, per-rep table with labels for personal-model training, and a replay of the
  recorded hand landmarks.

On 241 real exercise-video clips, the live engine tells complete from incomplete repetitions with 86–87% accuracy.

## What was built / changed
- **`packages/vision`**:
  - `hand.ts`: finger curl from joint angles, spread, thumb gap, nearest touch, pinch.
  - `metrics.ts`: per-rep ROM, hold, duration, peak speed, LDLJ, tremor; word bands; tap rhythm.
  - `reference.ts`: `ReferenceRecorder`, `fingerMatch`.
  - `games.ts`: `LevelAdapter`, `BloomGame`, `CatchGame`.
  - New signals `finger_spread`, `pinch`, `thumb_touch`.
  - The runner now reports `metrics` and `touched` per repetition.
  - 4 new exercises (catalog version 2).
  - Tests: `test/hand.test.ts` (13) and `test/golden.test.ts` (real videos; skipped without the dataset).
- **`ml/bench/export_golden_hand.py`**: landmarks of all wrist and open-hand clips for the golden test (git-ignored cache).
- **API**:
  - `exercise_attempts.trace` (migration 0003), validated `TraceIn`.
  - `GET /attempts/{id}/trace`, `has_trace` in session detail.
  - Sync keeps a stored trace when a newer copy omits it.
  - Export includes traces.
  - Catalog: hand exercises v2 live, plus `game_bloom` and `game_catch`.
  - OpenAPI/client regenerated.
- **Web**:
  - `screens/Exercise.tsx`: reference capture phase, live hand diagram, thumb-opposition target sequence, per-rep
    metrics, trace capture, results card, link to games.
  - `screens/Games.tsx`: game setup, stage overlay, results saved and synced.
  - `screens/SessionDetail.tsx`: per-rep table, labels, replay.
  - Programme editor in patient detail.
  - `components/HandDiagram.tsx`.
  - `hand/` (device storage, trace recorder, summary).
  - 113 new ID/EN strings (507 keys in total).
- **E2E**: `e2e/hand.spec.ts`. Patient side: reference → exercise → results → Bloom game → synced (sessions, metrics,
  trace, healthy_ref). Therapist side: verified, linked, session detail, replay plays, label saved, programme v1
  prescribed. Also axe and largest text on the games screen; `#/permainan` was added to the a11y matrix and Lighthouse.
- **Docs**:
  - ADR-0011.
  - BENCHMARK_REPORT §8.
  - SCREENS.md (screens 18–19 and additions).
  - DEVICE_CHECKS (hand items).
  - CREDITS (code adapted from hand_ai, neuros-rehab, Therapeutic-Hand-Rehab-Game, rehab-glove-trainer, telerehab).

## Decisions
[ADR-0011](../adr/0011-hand-module.md):
- joint-angle finger curl;
- a 3-take healthy reference;
- the per-rep *best* opening for the picture;
- LDLJ bands calibrated on synthetic signals;
- tremor as a practice indicator only;
- a user-confirmed side;
- an immutable catalog v2;
- pure game engines with a 5-round adaptation window;
- landmark trace replay at 10 fps instead of video.

## Verification
| Check | Result |
|---|---|
| `make test` | API **244 passed**, 2 skipped (container); **246/246** with the repo mounted; coverage 96%. Vision **45/45** (incl. golden). api-client 4/4; ui-tokens 62/62; i18n 6/6; check 507 keys × 2; web **57/57** |
| `make lint` | clean |
| Golden test (real videos, per-subject calibration) | Opening the hand: acc **0.864**, balanced 0.850 (sens 1.00, spec 0.70), 110/120 clips. Lifting the wrist: acc **0.868**, balanced 0.867 (sens 0.78, spec 0.95), 121/121 |
| `pnpm exec playwright test` on a clean `make up` rebuild | **70 passed, 0 failed**, twice in a row |
| Lighthouse | accessibility and best-practices **100** on 9 screens × mobile/desktop (incl. games) |

Bugs found by these tests and fixed:
- Healthy-hand capture timed out because the AI restarted on CPU mid-take. Takes now count tracked time only.
- Results showed 31% because the match was taken at the rep event, when the hand is back at rest. The per-rep best
  opening is used now.
- A newer sync copy without a trace erased the stored trace. JSON `null` vs SQL `NULL`: the column now uses
  `none_as_null`.
- The thumb in the hand picture was clipped, and the stage picture covered the hand. Both layouts are fixed.

## Known issues / risks / skipped items
- **Not testable with the dataset video.** Thumb opposition, pinch & hold, tapping and the Catch game need a real hand
  (the fake camera loops an open/close video). They are covered by unit tests on synthetic hands, and real-hand checks
  are in `docs/ui/DEVICE_CHECKS.md`.
- **Golden specificity for opening the hand is 0.70** (15 incomplete attempts reached the personal target). The
  personal model of §2 separates these better; using it live once a therapist has labelled reps is Block 12B (M11).
- **2D finger angles** are less accurate when the palm turns away; the framing tip asks for the hand flat toward the camera.
- **Tremor and smoothness are practice indicators**, compared within a person, never diagnoses (stated on screen and
  in the therapist view).
- **"Healthy hand" can be weak too.** If both sides are affected, the reference only describes today's best hand. The
  wording says "healthy hand"; a "both sides affected" variant is a follow-up.

## Next steps & what the team needs to decide
- **Teammate with a phone**: run the new hand rows in `docs/ui/DEVICE_CHECKS.md`, especially thumb opposition and Catch
  with a real hand.
- **Therapist interview**: are the LDLJ and tremor word bands and the game levels sensible? Should pinch & hold be 3 s
  for everyone?
- **Next block**: Block 09 (upper limb & posture: pose exercises, compensation cues, seated mode). Alternatively, Block 15
  (safety) if the pitch needs the red-flag flow first.
