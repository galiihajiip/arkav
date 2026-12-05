# ADR-0012: Upper limb & posture (M2): signals, compensation reminders, person anchor, motion amplification

- Status: accepted
- Date: 2026-12-05

## Context
Block 09 asks for:
- seated upper-limb training with trustworthy ROM and repetition counting;
- gentle compensation cues (trunk lean, shoulder hiking, trunk rotation) with personal thresholds;
- motion amplification for very weak patients;
- arm games;
- optional exemplar videos;
- golden tests on "Lifting an Object" and "Extending the Elbow";
- cue precision/recall on TRSP (LOSO), with the limitation stated in the UI and model card.

REGAIN sees the person with one ordinary front camera (2D, no depth).

## Decisions
### 1. Signals
`arm_elevation` (shoulder angle between trunk and upper arm; abduction from the front, flexion best from the side),
`elbow_angle`, `hand_mouth` (drinking proxy), `reach_side`, `hip_rise` (sit-to-stand) and **`hand_size`**.

The golden test showed that close-up elbow extension measured by hand height is useless: specificity 0.10. The hand
moves *toward* the camera, so its apparent size is the depth signal. Each value below is the area under the ROC curve
(AUC) for one signal separating complete from incomplete clips:

| Signal | AUC |
|---|---|
| Hand size, larger change in either direction | **0.93** |
| Hand size, one-sided (`ln` palm length) | 0.79 |
| Hand height | 0.86 range, but useless as a threshold rule |

With `hand_size`, live accuracy for elbow extension went from 0.51 to 0.87. Forward reach uses `hand_size` too, so depth
is measured from the front. Shoulder flexion and sit-to-stand say on screen that a side view works best and flag the
results `depth_partial`.

### 2. Compensation indicators
Twin implementations (`packages/vision/src/compensation.ts` = `ml/bench/comp_monitor.py`, parity test on TRSP fixtures).
Baseline = the person's own resting posture during calibration; threshold = max(minimum, k·σ of the baseline);
dwell 400 ms.

Benchmark: TRSP Kinect joints projected to a front camera 2.5 m away, LOSO (k and minimum tuned on the other subjects).

| Indicator | Measure | Frame AUC | Cue P/R, healthy simulations | Cue P/R, stroke patients |
|---|---|---|---|---|
| Lean | apparent shoulder width growing | **0.95** | 0.56 / 0.76 | 0.20 / 0.34 |
| Shoulder hiking | shoulder rising toward the head (shrug), larger side | 0.74 | 0.27 / 0.36 | 0.06 / 0.25 |
| Trunk rotation | width shrink; best alternative 0.57 | 0.54 | 0.66 / 0.14 | 0.05 / 0.04 |

**Decision**:
- Rotation is never shown from the front.
- Lean and hiking are recorded **per repetition as numbers for the therapist**, always.
- Spoken and on-screen **reminders are OFF by default**. A reminder that is wrong 80–95% of the time on patients
  confuses rather than coaches (consistent with ADR-0004).
- A therapist can turn reminders on per programme item (`posture_cues`), and a patient can opt in on the setup screen
  ("trial", with the limitation in the text).
- Reminders have an 8 s cooldown, only appear during a repetition, and never change a count or a score.

### 3. Person anchor
In the browser, the pose model latched onto a hanging cloth in a seated side-view test video. Even in Python, the full
model was wrong in 6% of frames, and lite in 52%.

The shoulders' position while the person is well framed becomes the anchor. Frames whose "person" jumps more than
max(1.2 shoulder widths, 0.15 frame) away are rejected (`lost_person`, "Tetap di tengah layar"), and calibration only
uses anchored frames. The heavy model was always right but costs 3×; offering it on fast GPUs is a follow-up.

### 4. Motion amplification
A runner option (1.5× or 2×) multiplies progress for counting and display. The arm games scale the wrist's distance from
the shoulder, after MotionBridge's motion amplification. Metrics (ROM, degrees, LDLJ) are computed on unamplified
signals. The badge "Dibantu 1,5×" is always on screen, and `amplify` is stored with the results.

### 5. Seated-first and safety
Every arm exercise is seated. Sit-to-stand is disabled until "A helper is next to me" is switched on.

### 6. Games
- **Pop the Bubbles** (`ReachPopGame`): bubbles are placed inside the person's own reach envelope (arm length measured
  live from the pose) by level.
- **Raise the Balloon**: the BloomGame hold engine on `arm_elevation`.

Both have 3 auto-adapting levels and amplification. Trace-the-path was not built.

### 7. Exemplar videos
`make exemplars` cuts one complete dataset clip per exercise into `apps/web/public/exemplars`, which is git-ignored and
for local use only while the dataset licence is unconfirmed (`docs/audit/LICENSES.md`). The setup screen shows a clip
only when one exists.

### 8. Catalog = engine
`packages/vision/test/fixtures/exercises.snapshot.json` (guarded by a vision test) is the single source for the
catalog builder and the API contract test. Changed definitions get a new immutable version (e.g. `extend_elbow` v2).

## Consequences
- Lean, hiking and rotation reminders need validation with patients and a therapist before they are on by default. A
  side camera or depth would be needed for rotation.
- Upper-body pose E2E uses a seated side-view dataset clip (`e2e/.cache/extend_elbow.y4m`, faces blurred by the dataset).
  Front-view upper-body behaviour on real phones is a device check.
