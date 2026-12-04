# BLOCK 09 — Module M2: Upper limb, posture & compensation

Goal: safe, seated-first upper-limb training with trustworthy ROM and rep counting, and **gentle compensation cues**.
Harvest: reach-and-rise (dwell-based rep cycle, prescription versioning; MIT), rehabitation (12 exercises, SPARC/LDLJ,
compensation flags, simulator), game-based-rehab-system (reach/arm-raise/two-hand/trace/balance games, personal range
calibration), MotionBridge (Kalman, motion amplification for weak movements), mmc-upper-limb (Alt Murphy measures; MIT),
Stroke_Rehab_System (LSTM form classifier: use only if Block 03 shows it helps), stroke-compensation-transfer-eval
(honest limits of compensation detection; MIT).

## Build
- Exercises: shoulder flexion, shoulder abduction, elbow flexion/extension, forward reach, side reach, hand-to-mouth
  (drinking-task proxy), lifting an object; sit-to-stand only behind a caregiver-present confirmation.
- Metrics: ROM per joint, reps, movement time, smoothness (SPARC/LDLJ or the Block 03 choice), trunk displacement,
  shoulder elevation, symmetry vs the unaffected side, quality flags with "not measurable from this angle" honesty.
- Compensation cues (trunk lean, shoulder hiking, trunk rotation) shown as friendly coaching ("Coba punggung tetap
  bersandar"), thresholds personalised during calibration, never as a score penalty without explanation.
- **Motion amplification option** for very weak patients: the on-screen avatar/game amplifies partial movement so effort
  is rewarded (clearly a training aid, not a measurement).
- Two or three games mapped to movements (reach-and-pop style, raise-to-lift, trace-the-path), with difficulty adaptation.
- Optional exemplar video side-by-side (from the exercise video dataset; record its source terms) to show "do it like this".

## Acceptance
- Golden tests on "Lifting an Object" and "Extending the Elbow" videos (rep MAE, complete vs incomplete).
- Compensation cue precision/recall reported on TRSP with LOSO, with the limitation stated in the UI copy and model card.
- E2E patient flow green with the fake camera; seated framing works on phone (portrait and landscape) and laptop.
Follow `prompts/_REPORT_FORMAT.md`.
