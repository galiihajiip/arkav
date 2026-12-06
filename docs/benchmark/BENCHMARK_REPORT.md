# REGAIN benchmark report (Block 03, 2026-12-04)

Hardware: Apple M1 Pro, 16 GB, CPU only. Software: Python 3.12, `mediapipe` 1.3.0 (Tasks API), scikit-learn.
Code: `ml/bench/` (run with `ml/.venv/bin/python bench/<script>.py`). Raw outputs: `docs/benchmark/results/`.
All evaluations are **group-aware**: no subject, patient, or speaker appears in both training and test data, except
where a method is explicitly "personal" (trained on the same person's *other* clips/trials, never the test one).

## Summary of decisions
| Task | Winner | Evidence | ADR |
|---|---|---|---|
| Live landmarks | MediaPipe Tasks; pose **full** default, **lite** on low-end devices, heavy not real-time | §1 | 0002 |
| Camera framing | Two modes: upper-body and close-up (hand/forearm on table) | §1 | 0003 |
| Rep quality (complete vs incomplete) | **Personal model** (therapist-labelled reps), blended with population model; rules only for counting/safety | §2 | 0004 |
| Compensation | Gentle cues only; personal model helps modestly but is not reliable | §3 | 0004 |
| Dysarthria | No detection score shown to patients; acoustic metrics + target-phrase practice + personal trend | §4 | 0005 |

## 1. Landmark models: speed and detection
Clean single-process CPU timing on 960×540 frames (`results/runtime_python_cpu_m1pro.json`):

| Model | p50 ms | p95 ms | ≈ FPS |
|---|---|---|---|
| Pose lite | 16.3 | 34.5 | 62 |
| Pose full | 36.0 | 51.1 | 28 |
| Pose heavy | 93.3 | 119.4 | 11 |
| Hand (2 hands) | 52.9 | 116.7 | 19 |
| Face + blendshapes | 26.3 | 68.2 | 38 |

Browser numbers with GPU delegate on phones are still to be measured (Block 07/16); these CPU numbers are an upper bound
on cost.

Detection on the 491 exercise clips (close-up, forearm/hand on a table, portrait): hand detected in **96–100%** of frames,
pose (body) in only **26–56%**, because shoulders/torso are mostly out of frame. On a 39-clip subset pose lite and full
detect equally (45.5% vs 45.9%, same wrist jitter); heavy detects 53% at 3× the cost (`results/pose_variant_subset40.json`).
→ ADR-0003 (close-up mode relying on hand landmarks).

## 2. Exercise quality: complete vs incomplete repetitions (BM-HAND-2 / BM-POSE-2 / BM-PERS-1 webcam)
Data: 491 clips, 4 exercises, 10 volunteer subjects. Labels come from folders (10 files named `04_02_00_*` exist in both
Complete and Incomplete folders, so the filename completeness code is wrong for them; fixed in the harness).
Features: per-clip kinematics (ranges/percentiles of elbow angle, shoulder flexion, wrist rise, hand openness, finger
spread, thumb-pinky distance, wrist extension, trunk drift, speed). Results (`results/bm_exercise_videos/summary_full.json`):

| Exercise | Clips / subjects | RULE (1 metric + Youden threshold) | POP (LOSO, logistic) | **PERSONAL** (own other clips) | BLEND |
|---|---|---|---|---|---|
| Lifting an object | 123 / 6 | 0.60 | 0.81 | **0.94** | 0.94 |
| Extending the elbow | 127 / 6 | 0.55 | 0.97 | **0.99** | 0.99 |
| Lifting the wrist | 121 / 6 | 0.54 | 0.87 | **0.99** | 0.98 |
| Opening the hand | 120 / 7 | 0.77 | 0.69 | **1.00** | 0.98 |

(AUC over pooled out-of-fold predictions. PERSONAL/BLEND coverage 84–100%: a clip is skipped when the subject's other clips
lack one class.)

**Confound control** (personal model, leave-one-clip-out):

| Exercise | Kinematic features only | Non-movement features only (detection rates, visibility, frame count) | Clip length only |
|---|---|---|---|
| Lifting an object | 0.94 | 0.79 | 0.83 |
| Extending the elbow | 0.99 | 0.80 | 0.59 |
| Lifting the wrist | 0.99 | 0.76 | 0.78 |
| Opening the hand | 1.00 | 0.80 | 0.77 |

**Reading.** Personal models built from a person's own labelled repetitions classify their new repetitions almost perfectly,
and clearly better than one generic threshold (0.54–0.77) or a population model (0.69–0.97). Movement features carry the
signal (kinematic-only ≈ full model). However, the dataset has a recording bias: non-movement features alone reach ≈ 0.8,
partly because incomplete attempts are shorter. Subjects are healthy volunteers simulating incomplete movement.
**Therefore:** REGAIN excludes non-movement features from scoring, and the claim to judges is "personal calibration
strongly outperforms generic thresholds on public data; validation with interleaved recordings and patients is next".

## 3. Compensation detection on stroke patients (TRSP, Kinect)
### 3a. Reproduction of stroke-compensation-transfer-eval (Block 02)
Unseen patients (LOSO): any-compensation AUC rules 0.62, brief 30-frame calibration 0.57, ST-GCN 0.70, dual-stream 0.70.
### 3b. BM-PERS-1 (our harness, `results/bm_pers1/`)
Held-out trial of each patient with compensation frames (P02, P03, P04, P05, P08, P09; P01/P06/P07 have none).
Frame-level any-compensation AUC, mean over patients, patient-bootstrap 95% CI:

| Method | Mean AUC | 95% CI | Per patient (P02 / P03 / P04 / P05 / P08 / P09) |
|---|---|---|---|
| RULE (baseline-relative indicators) | 0.64 | 0.46–0.80 | 0.77 / 0.34 / 0.95 / 0.54 / 0.73 / 0.49 |
| POP (other subjects) | 0.57 | 0.46–0.68 | 0.51 / 0.42 / 0.62 / 0.63 / 0.81 / 0.41 |
| **PERSONAL** (patient's other trials) | **0.67** | 0.59–0.75 | 0.51 / 0.65 / 0.74 / 0.69 / 0.83 / 0.61 |
| BLEND | 0.62 | 0.54–0.70 | 0.59 / 0.51 / 0.66 / 0.61 / 0.82 / 0.51 |

**Reading.** Personal training beats the population model for 5 of 6 patients and has the tightest CI, but compensation
detection stays unreliable (each patient has only 1–4 trials with few compensation frames). Consistent with Frontiers Med 2025
and the TRSP authors. → compensation = optional coaching cue, never a score; collect more labelled reps per patient during
the therapist calibration session.

## 4. Dysarthria detection baseline (BM-SPEECH-1, TORGO Kaggle copy)
1,216 utterances (≤ 120 per speaker), 11 speakers (5 dysarthric, 6 control), leave-one-speaker-out, language-agnostic
acoustic features (`results/bm_speech1/summary.json`):

| Model | Utterance AUC | Balanced accuracy | Speakers correct |
|---|---|---|---|
| Logistic regression | 0.68 | 0.65 | 8/11 |
| Gradient boosting | 0.68 | 0.64 | 9/11 |

Misses: mild dysarthric speakers (F03, M05 near 0.5) and one control flagged (MC04). With 11 speakers, uncertainty is large.
**Reading.** A population "dysarthria detector" is not trustworthy enough to show to patients, and TORGO is English.
REGAIN shows acoustic practice metrics (phonation time, DDK rate, pauses) and target-phrase accuracy as **personal trends**.
Follow-ups: frozen WavLM/HuBERT features (per dysarthria-main), target-phrase phoneme scoring (BM-PHRASE-1).

## 5. Not done yet (honest list)
| Benchmark | Status | Blocker / plan |
|---|---|---|
| BM-PHRASE-1 (target phrase, "aku sayang kamu") | English (TORGO) and synthetic Indonesian run in Block 11 (§11) | Still needs a consented Indonesian recording set (clear vs slurred, ideally people with dysarthria) |
| BM-FACE-1 (face asymmetry) | Run in Block 10 (§10) with pseudo-subjects | Still needs person-labelled, longitudinal data (YFP/AFLFP or consented team recordings) |
| BM-RT-1 in browser/phones | Not run | Block 07 (tasks-vision 1.2.3 vs 1.3.0 in Chromium/WebKit + real phones) |
| RTMPose challenger | Not run | Block 07 if FPS budget allows |
| Rep counting (multi-rep streams) | Partially | Dataset clips are single attempts; FSM counting tested in Block 07 golden tests on concatenated clips |
| SSL speech features (WavLM) | Not run | Heavier; follow-up |

## Reproduce
```bash
cd ml && uv venv --python 3.12 .venv && uv pip install -r pyproject.toml
.venv/bin/python bench/extract_landmarks.py --pose full --stride 2 --workers 6
.venv/bin/python bench/bm_exercise_videos.py --variant full
.venv/bin/python bench/bm_pers1_trsp.py
.venv/bin/python bench/bm_speech1_torgo.py --per-speaker 120
```

## 6. Browser engine performance (Block 07, 2026-12-05)
Chromium + fake camera (dataset "opening the hand" video at 15 fps), hand landmarker in a Web Worker, M1 Pro.
Steady-state medians from `e2e/perf.spec.ts`:

| Setup | tasks-vision | Delegate (actual) | FPS | Inference ms |
|---|---|---|---|---|
| Real GPU (Metal/ANGLE) | 1.2.3 | GPU | 15* | 30 |
| Real GPU (Metal/ANGLE) | 1.3.0 | GPU | 15* | 31 |
| CPU requested | 1.2.3 | CPU | 10 | 65 |
| CPU requested | 1.3.0 | CPU | 13 | 54 |
| Software GPU (headless), no fallback | 1.2.3 | GPU | 2 | ~500 |
| Software GPU (headless), adaptive fallback | 1.2.3 | → CPU | 12 | 55 |
\* capped by the 15 fps test camera. Real phones still to be measured by the team (README "Open it on a phone").
Decisions: ADR-0002 (pin 1.3.0), ADR-0007 (adaptive delegate).

## 7. Engine parity (Block 07)
`packages/vision` reproduces the benchmark's per-repetition features to 6 decimals on 16 golden clips, and its in-browser
personal model reproduces scikit-learn `LogisticRegression(C=0.5, class_weight="balanced")` probabilities to 4 decimals
(4 subjects × 20 reps). `wrist_n_peaks` was removed from scoring: it is numerically unstable under float rounding
(personal-model AUC change ≤ 0.004).

## 8. Live engine on real recordings (Block 08 golden test)
`packages/vision/test/golden.test.ts` runs the live `ExerciseRunner` frame by frame on every "Opening the hand" and
"Lifting the wrist" clip (landmarks from `ml/bench/export_golden_hand.py`).
- **Calibration:** per clip, from the same subject's other complete clips (p5/p95), with no leakage.
- **Prediction:** "complete" means the repetition state machine reached the target with dwell.

| Exercise | Evaluated | Accuracy | Balanced acc. | Sens. | Spec. |
|---|---|---|---|---|---|
| Opening the hand | 110/120 | 0.864 | 0.850 | 1.000 | 0.700 |
| Lifting the wrist | 121/121 | 0.868 | 0.867 | 0.783 | 0.951 |

This is a stricter, simpler rule than the per-clip personal model of §2 (AUC 0.99–1.00). It is the live counting rule
the patient actually sees. Rows: `results/golden_hand_block08.json`. ADR-0011.

## 9. Upper limb (Block 09): golden test and compensation cues
**Live engine on real clips.**
- Calibration: per-subject (the same subject's other complete clips).
- Rep MAE: each clip is one attempt, so the expected count is 1 for a complete clip and 0 for an incomplete one.

| Exercise | Evaluated | Rep MAE | Accuracy | Balanced acc. | Sens. | Spec. |
|---|---|---|---|---|---|---|
| Lifting an object (`hand_height`) | 123/123 | 0.057 | 0.943 | 0.943 | 0.903 | 0.984 |
| Extending the elbow (`hand_size`) | 127/127 | 0.126 | 0.874 | 0.875 | 0.883 | 0.866 |
| Extending the elbow with `hand_height` (previous) | 127/127 | 0.480 | 0.512 | 0.536 | 0.967 | 0.104 |
| Opening the hand / lifting the wrist (Block 08) | see §8 | 0.155 / 0.140 | 0.864 / 0.868 | | | |

Rows: `results/golden_block08_09.json`.

**Compensation cues on TRSP.**
- Data: Kinect joints projected to a front camera 2.5 m away.
- Protocol: LOSO; `ml/bench/bm_comp_cues.py`, `results/bm_comp_cues/summary.json`.
- Results: lean AUC 0.95; reminder precision/recall 0.56/0.76 on healthy simulations, 0.20/0.34 on stroke patients.
  Hiking (shrug) AUC 0.74 and patients P 0.06. Rotation AUC 0.54.
- Decision: reminders off by default, rotation never shown from the front, indicators recorded for the therapist.

ADR-0012, model card `MODEL_CARDS/compensation_cues.md`.

**Person anchor.** Pose tracking on a 708-frame seated side-view clip (Python, VIDEO mode):

| Model | Right person | Wrong object | No pose |
|---|---|---|---|
| Full | 79% | 6% | 14% |
| Lite | 42% | 52% | 6% |
| Heavy | 100% | 0% | 0% |

The browser showed the same failure, so frames away from the calibration anchor are now rejected.

## 10. Face asymmetry (Block 10, BM-FACE-1)
**Data and protocol** (`ml/bench/bm_face1.py`, `results/bm_face1/summary.json`):
- Data: Kaggle "Annotated Facial Images for Stroke Classification" (CC BY-SA 4.0), shipped in the
  Facial-Stroke-Recognition repo. 1,249 stroke and 2,500 non-stroke images; 3,715 with a detected face.
- Grouping: there are no person IDs, so 1,383 pseudo-subjects were built from near-duplicate images (dHash, Hamming
  ≤ 12, union-find).
- Features: MediaPipe Face Landmarker; 10 asymmetry features (ADR-0013); landmark cache in `ml/cache/face1.npz`.

| Analysis | AUC (all) | AUC (frontal, \|yaw\| ≤ 0.25, n = 3,548) |
|---|---|---|
| Logistic regression, random 5-fold (leaky) | 0.957 | 0.957 |
| Logistic regression, GroupKFold by pseudo-subject | 0.954 | 0.953 |
| Untrained rule (sum of z) | 0.787 | 0.791 |
| `mouth_v` alone | 0.919 | 0.924 |
| `bs_frown` alone | 0.916 | 0.918 |
| `eye` / `bs_cheek` alone | 0.73 / 0.70 | 0.74 / – |
| Image properties only (width, height, aspect; GroupKFold) | **0.857** | |
| Head yaw only | 0.364 | |

**Reading the numbers:**
- Image properties alone reach 0.857, so the classes differ by source as well as by face. The face-feature AUC is
  inflated by that bias and is **not** a stroke-detection accuracy.
- Grouping barely changes the AUC, but pseudo-subjects only catch near-duplicates, not the same person in two photos.
- What the benchmark does support: mouth-corner height and the frown blendshape carry the asymmetry signal. The
  comparison features follow from this.

**Decision:** no population score. REGAIN compares each check with the person's own baseline and escalates only a large,
consistent change (ADR-0013, `MODEL_CARDS/face_asymmetry.md`).

**Parity and E2E:**
- TS and Python features are identical on 6 dataset photos (`packages/vision/test/fixtures/face_parity.json`, numbers
  only).
- The E2E replays those landmark numbers through the real app: first check, a similar repeat, `much_different` against
  a seeded baseline (call 119, BE-FAST, urgent alert), and the smile exercise with symmetry 0.7.

## 11. Speech (Block 11): acoustic metrics vs Praat, BM-ASR-1, BM-PHRASE-1
**Acoustic metrics vs Praat.**
- Fixtures: 5 synthetic files (Praat KlattGrid vowels and Praat's eSpeak in Indonesian and English;
  `ml/bench/export_speech_fixtures.py`).
- Result (`packages/speech/test/acoustics.test.ts`): the TS implementation matches parselmouth on:
  - median F0 within 1% (actual ≤ 0.3%);
  - F0 SD within 0.1 st;
  - voiced fraction within 1 point;
  - intensity mean/SD within 0.2 dB (frame difference ≤ 0.13 dB);
  - MPT within 30 ms;
  - syllable nuclei, pauses and speaking time identical;
  - HNR within 2 dB on speech, both saturated (> 30 dB) on clean vowels.
- Found during the port, then fixed:
  - Praat's physical intensity window is 6.4 / min pitch;
  - its octave cost is relative to the pitch ceiling.

**BM-ASR-1 / BM-PHRASE-1** (`ml/bench/bm_asr1.ts`, run with the app's own `@regain/speech` code;
`results/bm_asr1/summary.json`, per-utterance `utterances.csv`):
- TORGO: 261 utterances, 6 control and 5 dysarthric speakers (the local Kaggle copy lacks FC02, F04, M01, M02).
- Synthetic Indonesian/English: macOS voices (local only), 2 rates, clean and with noise at 10 dB SNR.
- "Matched vs wrong" = the known-text score of the utterance's own prompt vs another prompt of the same kind.

| | tiny WER / CER | base WER / CER | tiny AUC matched vs wrong | base AUC matched vs wrong |
|---|---|---|---|---|
| TORGO control (n = 144) | 0.39 / 0.27 | **0.21 / 0.15** | 0.92 | **0.96** |
| TORGO dysarthric (n = 117) | 0.78 / 0.65 | **0.66 / 0.48** | 0.77 | **0.83** |
| – mild (F03, M03) | 0.53 / 0.39 | 0.38 / 0.22 | 0.91 | 0.95 |
| – moderate (M05) | 0.91 / 0.82 | 0.76 / 0.56 | 0.70 | 0.79 |
| – severe (F01, M04) | 0.98 / 0.85 | 0.92 / 0.72 | 0.67 | 0.72 |
| Indonesian synthetic, clean | 0.43 / 0.24 | 0.45 / **0.16** | 0.91 | **0.97** |
| Indonesian synthetic, 10 dB SNR | 0.62 / 0.41 | 0.53 / 0.28 | 0.81 | 0.87 |
| English synthetic, clean / 10 dB | 0.02 / 0.03 · 0.12 / 0.11 | 0.01 / 0.01 · 0.02 / 0.02 | 1.00 | 1.00 |
| Real-time factor (laptop CPU, Node) | 0.39 | 0.82 | | |

**Speaker level** (no fitted parameters, so no leakage):
- The mean phrase score separates dysarthric from control speakers with AUC 0.97 (base) or 0.95 (tiny).
- WER does the same with 0.97 / 0.87.
- With 11 English speakers this is a research observation, not a validated score. Per ADR-0005 and ADR-0014 it is not
  shown as a dysarthria score.

**Decision:** whisper-base (ADR-0014).
- Free-ASR intelligibility is shown as "words heard clearly".
- Target phrases use known-text scores per word, with provisional thresholds 0.3 / 0.1. The group means are: control
  0.57, mild 0.51, moderate 0.23, severe 0.12.

**Picture naming (single words).**
- Free Whisper-base recognises 4 of 10 synthetic Indonesian picture names exactly (e.g. "kucing" → "Buking",
  "apel" → "Apul").
- Closed-set known-text scoring picks the right picture name for 10 of 10 in Indonesian and 10 of 10 in English.
- The app therefore counts a picture as named when its name wins the closed set with ≥ 40% of the total score, or
  when free recognition heard it (`closedSetPick`).
- The rule was found when the Indonesian E2E naming check failed. It needs real speakers to confirm.

## 12. Action observation (Block 12, BM-AOT-1): exemplar similarity
**Code:** `ml/bench/bm_aot1.ts` runs the app's own `packages/vision/src/aot.ts` (features, trajectory, DTW).
**Outputs:** `results/bm_aot1/summary.json` and `by_exercise.csv`.

**Pairing rule:** every comparison pairs an exemplar clip with an attempt clip from a **different person** (or, for
VR-AOT, the other arm's recording). AUCs use the unrounded DTW distance. The similarity scale (logistic, centred at
0.34, width 0.065) only changes the percentage shown, not the ranking.

**A. Right vs wrong exercise.**
- Data: upper-limb exercise videos (491 clips, 4 exercises, hand-centred camera).
- Exemplar: one complete clip per subject; attempts are complete clips of all four exercises by other subjects.

| Hand features (openness, height) | shape (shown) | raw |
|---|---|---|
| Pooled AUC | 0.78 | 0.83 |
| Lifting an object | 0.78 | 0.88 |
| Extending the elbow | 0.89 | 0.92 |
| Lifting the wrist | 0.66 | 0.71 |
| Opening the hand | 0.95 | 0.98 |
| Median similarity, same exercise / different | 94% / 4% | 90% / 1% |

**Arm features on these videos:** shoulders are mostly out of frame, so only 2 exemplars were measurable. They are
not usable with this camera view; they are meant for an upper-body view (C).

**B. Complete vs incomplete repetitions** (same exercise, other subjects).

| Exercise | Size ratio AUC (`extentRatio`) | Shape similarity AUC |
|---|---|---|
| Lifting an object | 0.70 | 0.52 |
| Extending the elbow | 0.71 | 0.77 |
| Lifting the wrist | 0.88 | 0.70 |
| Opening the hand | 0.85 | 1.00 |

This is why the app shows the size separately from the shape.

**C. Arm features on VR-AOT** (Zenodo, CC BY 4.0).
- Data: 33 gestures × left/right arm, front view of a seated avatar, MediaPipe Pose on every frame.
- The arm was visible in 79–100% of frames; all 66 videos were usable.
- Exemplar: one side's version of a gesture. Positive pair: the other arm's version of the same gesture. Negatives:
  the other 32 gestures.

| | shape (shown) | raw |
|---|---|---|
| AUC same vs different gesture | 0.975 | 0.978 |
| Top-1 among 33 | 0.85 | 0.92 |
| Median similarity, same / different | 96% / 3% | 96% / 1% |
| 90th percentile similarity, different gestures | 58% | 53% |

This is an **optimistic upper bound**: one motion-capture performer and one avatar for both arms. It shows that the
side-independent arm features and DTW work; it does not show generalisation to stroke survivors. That needs
recordings of people (team to-do).

**Not measured yet:**
- similarity on stroke survivors;
- whether higher similarity tracks therapist ratings.

## 13. Personal models in the app, object detection, ADL segmentation (Block 12B)

### 13a. BM-PERS (webcam) reproduced with the app's code
`packages/vision/test/personalLoop.test.ts` re-runs §2's personal and population models on the 491 exercise clips
(14 kinematic features, the ones the live engine scores with) using the browser's `PersonalModel`. The scikit-learn
reference comes from `ml/bench/export_pers_fixture.py`, same imputation and solver settings. Every pair is within
0.001 AUC.

| Exercise | Personal | Population (LOSO) | App blend (prior if population AUC ≥ 0.75) | Abstained | Accuracy: all → scored only |
|---|---|---|---|---|---|
| Lifting an object | 0.947 | 0.802 | 0.953 | 20% | 0.90 → 0.95 |
| Extending the elbow | 0.993 | 0.970 | 0.993 | 12% | 0.95 → 0.99 |
| Lifting the wrist | 0.970 | 0.902 | 0.966 | 12% | 0.93 → 0.95 |
| Opening the hand | 0.995 | 0.673 | 0.995 (no prior) | 9% | 0.96 → 0.99 |

Personal accuracy is leave-one-clip-out within each subject; personal coverage is 84–100%.

**Reading.**
- Blending with the population model helps only where that model generalises across people. With a prior, opening the
  hand fell to 0.946; hence the gate.
- Abstaining removes errors, not only repetitions.
- The same caveats as §2 apply: healthy volunteers simulated the incomplete movements.
- The TRSP stroke result (§3b, Kinect) is not re-run in the browser, because the app does not use Kinect features.

### 13b. BM-OBJ-1: household-object detection (`ml/bench/bm_obj1.py`, `results/bm_obj1/summary.json`)

| Detector (MediaPipe Object Detector) | COCO val2017 AP50, cup / spoon / bowl / bottle (160 images, seeded) | CPU time per image (M1 Pro, TFLite) | Held bottle found (real webcams, 160 frames) | Avatar can/glass/bottle found (60 frames) |
|---|---|---|---|---|
| EfficientDet-Lite0 int8 | 0.31 / 0.08 / 0.30 / 0.18 | 20 ms | 12% | 18% |
| EfficientDet-Lite0 float16 | 0.33 / 0.07 / 0.32 / 0.19 | 49 ms | 1% | 13% |
| **EfficientDet-Lite2 int8** | **0.45 / 0.14 / 0.37 / 0.32** | **53 ms** | **22%** | **60%** |
| EfficientDet-Lite2 float16 | 0.46 / 0.17 / 0.38 / 0.33 | 157 ms | 24% | 63% |
| SSD MobileNet v2 | 0.27 / 0.06 / 0.28 / 0.09 | 36 ms | 0% | 2% |

**Reading.**
- Spoons are rarely found by any model.
- A held object, partly hidden by the hand, is found in at most a quarter of frames.
- So the detector only locates the object while it stands still. The phases come from hand and pose landmarks (13c),
  and the person can mark the object by tapping when it is not found.
- Lite2 int8 keeps almost all of Lite2's accuracy at a third of the cost.

### 13c. ADL phase segmentation
- **Data:** the VR-AOT "Move Can" avatar clip (CC BY 4.0) run through the app's pose, hand and object models
  (`ml/bench/export_adl_fixture.py`).
- **Object location:** the can was located from the first 3 s of detections (63% of frames had a container).
- **Movements:** both moves were segmented (table → box, box → table), with no false grasp from the hand resting next
  to the can.

| Move | Reach | Grasp | Carry | Path ratio |
|---|---|---|---|---|
| 1 | 1.6 s | 0.4 s | 1.3 s | 1.58 |
| 2 | 1.5 s | 0.5 s | 1.4 s | 1.43 |

- **Synthetic cup and spoon movements:** in the unit tests, two drinks are scored as reaching the mouth, and a lift
  that stops halfway is not.
- **Not yet measured:** people with real cups and spoons (team recording).

## 14. BE-FAST self-check triggers (Block 15, BM-BEFAST-FACE)
**Question.** A first-time self-check has no personal face baseline, so the face item needs an absolute trigger. It is
an escalation trigger only: a value below it never means "no stroke", and the app never says so.

**Data and protocol** (`ml/bench/bm_befast_face.py`, `results/bm_befast_face/summary.json`):
- Same cached MediaPipe features and dataset as BM-FACE-1 (§10); frontal faces only (|yaw| ≤ 0.25): 3,548 photos,
  1,244 stroke, 2,304 non-stroke.
- The trigger is a percentile of the **non-stroke** distribution, so the false-alarm rate on this data is set in advance.

| Trigger | False alarms (non-stroke above) | Stroke photos above |
|---|---|---|
| `mouth_v` > p95 (0.0934) | 5.0 % | 60.1 % |
| `bs_frown` > p95 (0.0153) | 5.0 % | 59.4 % |
| **Either above its p95 (used)** | **9.9 %** | **79.2 %** |
| `mouth_v` > p99 (0.1286) | 1.0 % | 42.0 % |

**Reading the numbers.** The dataset is source-biased (§10: image properties alone reach AUC 0.857), photos are not
smiles taken on cue, and there are no person IDs, so "79 % of stroke photos above" is not a sensitivity. The table
supports only the false-alarm side: about 1 in 10 healthy frontal faces would be asked to call 119 by the face item
alone. Escalating on a false alarm is the acceptable error in an emergency screen; staying silent is not.

**Personal baseline.** When the person has earlier face checks (Block 10), their own baseline decides ("different",
z ≥ 3 on the smile), plus the absolute trigger × 1.5 as a backstop.

**Arm drift.** No labelled data exists for webcam arm drift. The rule is geometric and stated as such: drift difference
≥ 0.25 shoulder widths (≈ 9–10 cm at the wrist) or one arm ≥ 0.35 down over the 10 s hold, or one arm never raised.
Landmark jitter is ≈ 0.02 shoulder widths (unit test `befast.test.ts` "small jitter does not trigger").

**Known earlier weakness.** Many users already had a stroke: an old facial palsy or arm weakness would trigger every
time. When the profile lists that impairment, a concerning reading asks "worse than usual?" (yes / not sure →
escalate). When the camera cannot measure, the person or a companion is asked directly. Speech is judged the same way,
by listening to the recording (BE-FAST "S" is a human judgement; automatic speech recognition is unreliable on
dysarthric speech, ADR-0014).
