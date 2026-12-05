# Model card: REGAIN compensation (posture) indicators and reminders

**What it is:** a rule-based 2D posture monitor (no learned weights).
- Code: `packages/vision/src/compensation.ts`, with an identical Python twin in `ml/bench/comp_monitor.py`.
- Input: the shoulders and head (ear midpoint) from MediaPipe Pose, front camera.
- Baseline: the person's own resting posture during calibration.

**Outputs, per frame and per repetition:**
- `lean`: apparent shoulder width growth;
- `hiking`: shoulder rising toward the head;
- `rotation`: width shrink.

All are measured in shoulder widths relative to the baseline. A reminder fires when an indicator stays above its personal
threshold (max(minimum, 3σ of the baseline)) for 400 ms.

**Intended use:** gentle posture reminders during seated arm exercises, *only when a therapist or the patient turns them
on*, plus numbers in the therapist's per-repetition table. **Not** a measure of compensation severity, never a score, and
never a diagnosis.

**Evaluation** (`ml/bench/bm_comp_cues.py`, results in `docs/benchmark/results/bm_comp_cues/summary.json`):
- Data: Toronto Rehab Stroke Pose: 9 stroke patients and 10 healthy subjects simulating compensations; Kinect joints
  projected to a front camera 2.5 m away; frame labels by the dataset.
- Protocol: leave-one-subject-out for the two tuned constants (k, minimum).

| Indicator | Frame AUC (all) | Patients precision / recall | Healthy precision / recall |
|---|---|---|---|
| Lean | 0.95 | 0.20 / 0.34 | 0.56 / 0.76 |
| Shoulder hiking | 0.74 | 0.06 / 0.25 | 0.27 / 0.36 |
| Trunk rotation | 0.54 | 0.05 / 0.04 | 0.66 / 0.14 |

**Limitations:**
- Patients have few compensation frames.
- Natural movement during reaching (the shoulder rises when the arm rises) causes false reminders.
- Rotation is a depth movement and is therefore off from the front.
- Kinect-to-camera projection approximates, but is not, a phone camera.
- The parity fixture covers 3 trials.

**Defaults that follow:**
- Reminders are off.
- Rotation is never shown from the front.
- Reminders have an 8 s cooldown, only appear during repetitions, and never change counts.
- The UI copy says reminders "can be wrong".

**Next:** validate with patients filmed by a phone camera, and use therapist-labelled repetitions (M11) for a personal
compensation model.
