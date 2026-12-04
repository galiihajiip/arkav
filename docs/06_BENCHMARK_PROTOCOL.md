# 06 — Benchmark & audit protocol

Goal: choose models and methods **by evidence**, and be able to defend every number in front of judges.

## Rules
1. **Group-aware splits only.** Split by subject/speaker (LOSO, GroupKFold, or fixed held-out speakers). Any
   image-level or clip-level random split with repeated subjects is invalid. `stroke-detection-main` already
   documents how this inflated its accuracy from "94%" to much lower.
2. **Reproduce before you trust.** For each repo claim: claimed value, reproduced value, split, data, command,
   commit/hash, hardware, runtime. Status ∈ {reproduced, partially reproduced, not reproducible (why), not attempted (why)}.
3. **Report the right metrics**
   - Classification: balanced accuracy, sensitivity, specificity, ROC-AUC, PR-AUC, with 95% CIs (bootstrap by subject); confusion matrix.
   - Rep counting: MAE, off-by-one rate, per-exercise.
   - Angles/kinematics vs reference: Bland–Altman bias & limits of agreement, ICC(2,1), RMSE.
   - Speech: WER/CER for ASR (per speaker, per severity), balanced accuracy for detection at speaker level.
   - Runtime: FPS and latency p50/p95 on (a) Apple Silicon laptop, (b) mid-range Windows laptop if available,
     (c) a mid-range Android phone, (d) iPad/iPhone. Model size and cold-start time. Memory.
4. **Same code path.** The kinematics/rep logic measured offline is the same package used live in the browser.
5. **Robustness slice.** Lighting (dim), angle (frontal vs 45°), partial occlusion, distance, seated vs standing,
   elderly appearance, wheelchair if data allows, skin tone diversity, glasses/hijab/masks for face.
6. **Calibrated uncertainty.** Each live measure exposes a quality/confidence flag; the UI hides or greys out a
   measure when it is not trustworthy.
7. **No synthetic results passed as real.** Synthetic/simulated data may be used for tests, labelled clearly.

## Benchmarks to run (minimum)

| ID | Question | Data | Candidates |
|---|---|---|---|
| BM-HAND-1 | Which hand tracker is most stable and fastest in browser? | Upper-limb exercise videos (opening the hand, lifting wrist), own recordings | MediaPipe Hand Landmarker (float16 / full), alternatives found in research |
| BM-HAND-2 | Rep counting & completeness for "opening the hand" / "lifting the wrist" | Exercise videos Complete vs Incomplete | Threshold FSM (hysteresis + dwell) vs small temporal model on landmarks |
| BM-POSE-1 | Best pose model in browser for seated upper-limb exercises | Exercise videos; REHAB24-6 if downloaded | MediaPipe Pose lite/full/heavy, RTMPose/RTMW (ONNX Runtime Web), MoveNet |
| BM-POSE-2 | Rep counting & completeness for lifting an object / extending the elbow | Exercise videos | Same as BM-HAND-2 |
| BM-COMP-1 | Can compensation be cued reliably? | TRSP (`archive/`), IntelliRehabDS | Rule-based indicators (trunk displacement, shoulder elevation) vs RF/GBDT vs ST-GCN; follow `stroke-compensation-transfer-eval-main` methodology |
| BM-FACE-1 | Face asymmetry screening | Datasets used by `Facial-Stroke-Recognition-main`, `FP-codebase-repo-main` (check provenance), YFP if obtainable | Hand-crafted asymmetry features + LR/XGBoost, MediaPipe blendshape L/R deltas, mesh-image CNN; subject-independent |
| BM-FACE-2 | Personal-baseline change detection | Own recordings (team members simulating asymmetry, labelled as simulation) | Z-score vs baseline distribution |
| BM-SPEECH-1 | Dysarthria detection | `archive-3` (TORGO-derived) | Acoustic features (eGeMAPS) + LR; frozen WavLM/HuBERT + small head (per `dysarthria-main`); LoRA (per `Dysarthic-Speech-master`) |
| BM-SPEECH-2 | ASR for intelligibility exercises (ID + EN) | TORGO for EN; small own Indonesian sentence set | Whisper variants (on-device vs server), wav2vec2 dysarthria (`asr-dysarthria-main`), Indonesian fine-tunes |
| BM-RT-1 | Device runtime matrix | — | All shortlisted live models |

## Outputs
- `docs/benchmark/BENCHMARK_REPORT.md`: tables + charts + the winner per task + why + limits.
- `docs/benchmark/MODEL_CARDS/*.md`: one per shipped model (intended use, data, metrics, limits, licence).
- `ml/` harness runnable with `make bench` (Docker profile `bench`), results as CSV/JSON committed under
  `docs/benchmark/results/`.
- ADRs for each choice.
