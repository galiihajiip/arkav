# ADR-0016: Personal-model loop (M11), daily activities with real objects (M12), extra therapy tools (M13)

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0004 (compensation as cues, personal models), ADR-0009 (offline sync), ADR-0012 (upper limb),
  ADR-0015 (VR-AOT avatar clips)

## Context
Block 12B asks for three things:
- **M11, REGAIN's main differentiator:** a therapist labels a patient's repetitions; a per-patient model is trained from
  them, blended with a population model; it abstains when unsure and queues those repetitions for review (active
  learning); it detects drift; it explains its judgements.
- **M12:** daily activities with real household objects: a cup to the mouth, a spoon from a bowl, moving an object.
  Object detection is fused with hand and pose landmarks to segment the phases.
- **M13:** a communication board (AAC), "use your weak hand" reminders, periodic function tests, phone-as-sensor, EMG
  input with a simulator, a mood and fatigue journal, and swallowing and walking education.

Acceptance:
- BM-PERS-1 reproduced in the app's offline test;
- the calibration → model → scoring → abstain → review loop covered by an E2E test;
- an ADL task working on a fake camera;
- the tools covered by unit and E2E smoke tests, in ID/EN, at the largest text size and in dark mode.

## 1. Personal-model loop (M11)

### Model
Kept from Blocks 03 and 07: standardised, class-balanced, L2 logistic regression on 14 per-repetition kinematic features
(`clipFeatures.ts`, Python parity). k-NN and gradient boosting were considered in Block 03 but are not used: with 4–20
labelled repetitions, logistic regression is the most stable, trains exactly in the browser (Newton–Raphson in
milliseconds), and its weights explain the judgement.

**Reproduced in the app's offline test** (`packages/vision/test/personalLoop.test.ts`):
- the 491 exercise-video clips are run with the app's own `PersonalModel`;
- the results match scikit-learn within 0.001 AUC.

| Exercise | Personal (own other clips) | Population (other people) | App blend |
|---|---|---|---|
| Lifting an object | 0.947 | 0.802 | 0.953 |
| Extending the elbow | 0.993 | 0.970 | 0.993 |
| Lifting the wrist | 0.970 | 0.902 | 0.966 |
| Opening the hand | 0.995 | 0.673 | 0.995 (prior off) |

### Blending with a population prior
- **How:** the personal and population logits are combined as `z = α·z_personal + (1 − α)·z_population`, with
  `α = n / (n + 8)` for `n` labelled repetitions. The population model is shipped (`popPriors.ts`, ~4 kB); the dataset
  itself is not.
- **When the prior is used:** only when the population model generalised across people (LOSO AUC ≥ 0.75, `MIN_PRIOR_AUC`).
  - With a prior, opening the hand dropped from 0.995 to 0.946.
  - Lifting an object gained 0.947 → 0.953.
  - The gate keeps the gain and avoids the loss.
- **Exercises outside the dataset** get no prior and run on personal data only.
- **Known mismatch:** the prior was fitted on whole clips, while the app scores repetition segments. This is acceptable
  because α grows quickly with labels.

### Abstaining
The model gives no score in two cases:
- **uncertain:** |p − 0.5| < 0.15 (the "normal" setting) or < 0.30 (the therapist's "more careful" setting);
- **unfamiliar:** the repetition's RMS standardised distance from the training repetitions is above 4.

Effect, leave-one-out on the clips: 9–20% of repetitions abstain, and accuracy on the ones it scores rises:

| Exercise | All repetitions | Scored only |
|---|---|---|
| Lifting an object | 0.90 | 0.95 |
| Extending the elbow | 0.95 | 0.99 |
| Lifting the wrist | 0.93 | 0.95 |
| Opening the hand | 0.96 | 0.99 |

The patient then sees a neutral "your therapist will look at this one", never a guessed score.

### Active learning
- `GET /patients/{id}/reps?abstained=…&labelled=…` lists repetitions across sessions.
- The review screen orders unlabelled repetitions by uncertainty: abstained first, then those closest to 50%.
- Labels feed the next training.
- Retraining creates a new immutable version (`personal_models`).
- Training data travel with each repetition as `cf_*` features, so the model can always be retrained from the server.

### Calibration session
- The therapist, signed in on their own device, runs the exercise for the patient: `?calibrate=1&patient=…&n=…`.
  - The server already allowed therapists to record for linked patients, with the patient's cloud-sync consent.
- A labelling bar appears after each repetition (Complete / Incomplete / Compensation / Skip).
- At the end the app uploads the repetitions, attaches the labels, and trains and stores version 1 in the browser.
- **Remote alternative:** label in the session page or the review queue, which has a replay of that single repetition.
  The replay now also covers arm exercises (arm trace layout: 9 pose points).

### Drift
On the therapist's patient page, recent unlabelled repetitions are compared with the training repetitions. Recalibration
is suggested when either holds (at least 8 recent repetitions):
- their median standardised distance is above max(2, 1.6 × the training median);
- half of them abstained.

The direction (better or worse) is read from the model's mean probability.

### Explanation
For each queued repetition the review screen shows:
- the 3 nearest labelled repetitions (in standardised feature space);
- the 3 features with the largest logit contribution, with their direction.

## 2. Daily activities with real objects (M12)

### Detector options (BM-OBJ-1, `ml/bench/bm_obj1.py`, BENCHMARK_REPORT §13)

| Detector | COCO val AP50, cup / spoon / bowl / bottle | CPU time per image | Held bottle found (real videos) | Avatar can/glass found |
|---|---|---|---|---|
| EfficientDet-Lite0 int8 | 0.31 / 0.08 / 0.30 / 0.18 | 20 ms | 12% | 18% |
| EfficientDet-Lite0 float16 | 0.33 / 0.07 / 0.32 / 0.19 | 49 ms | 1% | 13% |
| **EfficientDet-Lite2 int8 (chosen)** | **0.45 / 0.14 / 0.37 / 0.32** | **53 ms** | **22%** | **60%** |
| EfficientDet-Lite2 float16 | 0.46 / 0.17 / 0.38 / 0.33 | 157 ms | 24% | 63% |
| SSD MobileNet v2 | 0.27 / 0.06 / 0.28 / 0.09 | 36 ms | 0% | 2% |

COCO val: 160 images, seeded.

**Options not run:**
- **YOLO-family ONNX in the browser** needs a second runtime (onnxruntime-web is already shipped for Whisper, but adds
  ~10 MB of model) and has AGPL licensing for Ultralytics weights.
- **Roboflow-trained models** need an account and per-dataset licences.

Both stay options once we have our own labelled clips.

**Decision:**
- Lite2 int8, MediaPipe Object Detector, in the same worker and runtime.
- It runs twice per second on the CPU (quantised model). The ADL screen uses the lite pose model to keep the frame rate up.

### The detector locates; landmarks segment
Held objects are found in only ~22% of frames, so:
- the detector is used to find the object while it stands still: the median of the matches over the first seconds, and
  updates near the expected place between movements;
- the phases come from the hand and pose landmarks:
  - grip point = palm centre;
  - a ≤ 350 ms running median;
  - time-based speed smoothing (τ = 120 ms) in shoulder widths per second, with hysteresis;
  - settle = still for 300 ms;
  - works from 3 to 30 fps (unit-tested).

**Phases:** reach (only *towards* the object, so a hand resting next to it is not a grasp) → grasp → transport → goal
(mouth within 1.1 shoulder widths, or the object put down ≥ 0.5 shoulder widths away) → return/release.

**Measures per repetition:**
- phase durations;
- transport straightness (path ÷ distance);
- sub-movements (speed peaks with hysteresis);
- LDLJ;
- trunk shift.

**No silent failure:** when the detector does not find the object, the person taps it on the screen, or presses "my
hand is on the cup" (a keyboard-accessible alternative).

### Safety
- empty, unbreakable objects only; seated;
- a companion must be confirmed for the first 3 sessions;
- no food or drink in the spoon task.

### Test data
- **Golden sequence and E2E fake camera:** the VR-AOT "Move Can" avatar clip (CC BY 4.0).
- **Synthetic:** cup-to-mouth and spoon movements in unit tests.
- **Not yet done:** a team-recorded cup clip. It needs consent; the path is documented.

## 3. Extra therapy tools (M13)

| Tool | Decision |
|---|---|
| **AAC board** | 16 built-in tiles (4 urgent: pain, toilet, call family, breathless: chime + said twice). Speaks even with voice guidance off. Family can add and hide tiles. Stored on the device; also in `profile.extra.aac` for a signed-in patient. Optional voice: a spoken keyword picks the tile. |
| **Weak-hand reminders** | 10 everyday tasks, a daily choice, a self-report (which hand, how hard), and a score (weak hand = 1, both = 0.5). Synced as `assessments.kind = weak_hand`. **Reminders are local** (Notification API while the app runs, plus "missed today" banners on opening). Web Push needs a push service and VAPID keys and is left for Block 15/16. |
| **Function tests** | On-screen blocks (60 s, lift over the wall) and pegs (9 holes, time), by pinch with the hand tracker or by touch. Weekly due date; therapist trend. Labelled everywhere as **app-based proxies, not the clinical tests or their norms**. The input kind is recorded because touch and hand are not interchangeable. |
| **Phone as sensor** | DeviceOrientation pitch/roll → the same repetition state machine (60% target) and range in degrees. iOS permission on a tap. Desktops are told plainly after a few seconds without readings. |
| **EMG** | One interface with three sources: Web Serial (one integer per line), Web Bluetooth (Nordic UART, int16), and a simulator from MUSED-I (stroke patient 1, 20 Hz envelope, derived numbers only, labelled as a simulation). Activation is between the person's own rest and best effort. Game: keep the balloon in the band for 1 s. |
| **Mood & fatigue journal** | Emoji scales (mood 0–4, tiredness and pain on the 0–10 symptom scale) → `symptom_checks` (context daily, new `mood` column). A tiring or painful day gives a lighter session (60% of reps, at least 3), never harder. Three low-mood days in a row raise one `low_mood` alert per day for the family and therapist; it is gentle and never a diagnosis. |
| **Swallowing & walking** | Education and therapist-set reminders only; explicitly no camera or microphone scoring (choking and fall risk). |

**Migration 0005:**
- `symptom_checks.mood`;
- `assessments.kind` `weak_hand`;
- `alerts.kind` `low_mood`.

**`PATCH /profile`** now merges `extra`, so features owning different keys do not overwrite each other; a `null` value
deletes a key.

## Consequences
- **What is not yet known:**
  - the personal-model numbers on stroke patients' webcam data (only healthy volunteers and Kinect data so far);
  - ADL phase timing on real people with real cups;
  - the EMG path with real hardware.

  All three are listed as team actions in `docs/progress/BLOCK_12B.md`.
- **Assets:** the object detector adds 7.5 MB, cached by the service worker on first use of the ADL screen.
- **New catalog kinds** (`adl`, `function_test`, `sensor`) are generated from package snapshots and enforced by a
  contract test.
