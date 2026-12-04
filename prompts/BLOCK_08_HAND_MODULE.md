# BLOCK 08 — Module M1: Hand & finger rehabilitation

Goal: the best home hand-rehab experience we can build on a webcam/phone camera, for a weak, stiff, possibly
tremulous hand, using the Block 07 engine. Harvest from (per `docs/audit/HARVEST_MAP.md`): HTV-main (calibration,
exercise definitions, replay), rehab-glove-trainer (healthy-hand reference averaging, % hand-size error),
hand_ai (therapist-calibrated thresholds, hysteresis reps, 4-parameter scoring), Therapeutic-Hand-Rehab-Game (tremor
damping, pinch hysteresis), neuros-rehab (healthy hand teaches affected hand, per-finger guidance), telerehab
(per-patient calibration, Butterfly Garden and Open/Close games, demo camera). Owner permission obtained for all of
these: port and adapt code freely, and credit sources in `CREDITS.md`.

## Build (choose and extend based on clinical research from Block 01)
- Exercises: fist open/close, finger spread, thumb opposition to each fingertip, pinch & hold, wrist flex/extend,
  finger tapping (speed/regularity), and at least one functional task proxy (e.g. reach-grasp-release with a virtual object).
- Per-finger feedback against the **healthy-hand reference**, shown as a simple big visual (e.g. a hand diagram with
  fingers filling up), not raw numbers. Numbers go to the therapist view.
- Metrics: per-joint ROM, rep count, hold time, smoothness, tremor estimate, speed, match % vs reference, quality flags.
- Two games built on hand openness/pinch with three difficulty levels and auto-adaptation; large targets, calm visuals,
  generous tolerance at "easy", celebratory but gentle feedback.
- Left/right handling: user-confirmed affected hand; never trust the model's handedness label alone.
- Therapist: prescribe sets/reps/levels; review per-rep data and landmark replay.

## Acceptance
- Golden tests on "Opening the Hand" and "Lifting the Wrist" videos (complete vs incomplete distinguished with reported accuracy).
- Full patient flow (calibrate → exercise → game → summary → synced) passes E2E with the fake camera.
- Works at the largest text size, in dark mode, in ID and EN, fullscreen on phone and tablet.
Follow `prompts/_REPORT_FORMAT.md`.
