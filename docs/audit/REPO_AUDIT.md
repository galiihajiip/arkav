# Reference repo audit (Block 02, 2026-12-04)

All runs happened on copies in a scratch build directory (originals in `references/repos/` untouched), on macOS 26.2
arm64, Node 26.8.2, Python 3.11/3.12 via uv, isolated venvs per repo, with a private npm cache. Reproduction script:
`ml/audit/run_python_repo_tests.sh`. Licences: `LICENSES.md`. Datasets: `DATASETS.md`.

## Cross-cutting findings
1. **MediaPipe legacy API is gone.** `mediapipe==0.10.14` no longer resolves on PyPI for these environments; current
   release is **1.3.0** and `mp.solutions` no longer exists. Nine repos still call `mp.solutions` (AI-Assisted-CV,
   FP-codebase ×3, MotionBridge, Stroke_Rehab_System, neural-hand, rehabitation, stroke-detection, stroke-rehab-system,
   telerehab). Their tracking code must be ported to the **Tasks API** before reuse. REGAIN uses Tasks API only.
2. **Several headline metrics are not valid evidence.** StrokeCare AI (Facial-Stroke-Recognition) reports 94.6% accuracy /
   0.987 AUC, but the "test" set is all 3,715 images including training data, with a random image-level split and no
   person IDs. Stroke_Rehab_System's LSTM uses `random_split` over windows (leakage risk) and ships no data. The
   dysarthric ASR's WER 0.18 is probably on speakers seen in training. Trustworthy protocols exist in FP-codebase (LOSO),
   stroke-detection (StratifiedGroupKFold by person), dysarthria-main (speaker-level), and stroke-compensation-transfer-eval.
3. **Strong engineering in browser repos.** HTV (174 tests), neuros-rehab (12), game-based-rehab-system (18),
   reach-and-rise (9) all pass cleanly and build: good sources for REGAIN's web front end.
4. **No secrets committed.** 11 repos load pickle/joblib/torch checkpoints; REGAIN must load only models it produced or
   use `weights_only=True`/safetensors.

## Summary matrix
Value = usefulness to REGAIN (H/M/L). "Tests" = result in our environment.

| Repo | Domain | Stack | Tests / run | Licence | Key claim | Claim status | Value |
|---|---|---|---|---|---|---|---|
| HTV-main (ReMotion) | Hand, 3D replay, voice coach | Vite/TS, MediaPipe Tasks | **174/174 pass**, build OK | none | — | n/a | **H** |
| neuros-rehab-main | Hand + face/mouth, voice-first | React 19/Vite, tasks-vision 0.10.34 | **12/12 pass**, build OK (chunk > 500 kB warning) | none | — | n/a | **H** |
| game-based-rehab-system-main (CogniCare) | Arm, balance, cognition, ADL games | Vanilla JS, MediaPipe vendored | **18/18 pass** | none | — | n/a | **H** |
| reach-and-rise-main | Elbow games, prescriptions | Node 22, MediaPipe Pose Lite | **9/9 pass** | MIT | — | n/a | **H** |
| hand_ai-master | Therapist-calibrated hand exercises, reports | Next.js 16, Prisma | No tests; **build OK** | none | — | n/a | **H** |
| rehabitation-main | 12 exercises, 27 games, SPARC/LDLJ | Python + web | **206 pass** (excluding Windows-only `kinect_test.py`) | none | — | n/a | **H** |
| Facial-Stroke-Recognition-main (StrokeCare AI) | Face screening, BE-FAST, portal | React 19, FastAPI, XGBoost | **6/6 pass** | none | 94.6% acc, AUC 0.987 | **Invalid** (evaluated on training data; no person IDs) | **H** (pipeline), model ✗ |
| stroke-compensation-transfer-eval-main | Compensation detection study | Python, sklearn, torch | No unit tests; TRSP study run (see below) | MIT | Calibration does not rescue transfer | see below | **H** |
| mmc-upper-limb-main | Webcam measure validity | Python | **26 pass, 1 skip** | MIT | — | n/a | **H** (measures) |
| Hand-Rehab-AI-main | Hand CV + diary NLP | Flask, PyTorch | **60/60 pass** | MIT | Diary F1 (synthetic) | Synthetic test set disclosed by authors | M |
| rehab-glove-trainer-main | Healthy-hand reference, % hand-size error | PySide6, MediaPipe | **28/28 pass** | none | — | n/a | M–H |
| telerehab-hand-therapy-main | Hand games, calibration, reports | PyQt | **200 pass**, 2 fail + 9 errors (all need legacy `mp.solutions`) | eval-only (permission obtained) | — | n/a | M |
| dysarthria-main | Dysarthria detection research | Python, WavLM | Lightweight suite **10/10 OK**; full suite needs torch + TORGO caches | none | Balanced acc ≈ 0.85 | Not reproduced (needs frozen caches); methodology sound | **H** (method) |
| Dysarthic-Speech-master | HuBERT + LoRA detection | Colab notebooks | Not run (Colab-only) | none | Report in PDF | Not attempted | M |
| asr-dysarthria-main | Dysarthric ASR, ONNX in browser | wav2vec2-XLS-R, TS web app | Not run yet (model download in Block 03) | none (model card separate) | WER 0.18 | Likely speaker-overlap; retest on held-out speakers impossible with TORGO (contaminated) | M |
| stroke-detection-main | Face droop classifier | MediaPipe Tasks, sklearn | Not run (no data) | none | Old 94% retracted by author | Author already flagged leakage | M (lesson) |
| FP-codebase-repo-main | Facial paralysis, mesh + ResNet50 LOSO | PyTorch | Not run (no AFLFP/YFP data) | none | Acc 90.6%, AUC 0.987 (LOSO) | Not attempted (data access) | M |
| Stroke_Rehab_System-main | RN app + FastAPI, LSTM form, RF recommender, compose | PyTorch, FastAPI | Not run (no dataset shipped) | none | — | LSTM split `random_split` → leakage risk | M (backend shape) |
| Therapeutic-Hand-Rehab-Game-main | Pinch-to-grab game | pygame, MediaPipe Tasks | Not run (needs camera/GUI) | none | — | n/a | M |
| AI-Assisted-CV-...-Monitoring-main | Index-finger ROM, ROM prediction | Streamlit | Not run (legacy API) | none | — | n/a | L |
| MotionBridge-main | Kalman + motion amplification | Python, pygame, ESP32 | Not run (legacy API, hardware) | none | — | `lstm_predictor` never implemented (README) | M (ideas) |
| remorehab-main | 2D mirror therapy web page | Vanilla JS | No tests; static page | MIT | — | n/a | **H** (mirror mode) |
| mirror-hand-main | Quest mirror therapy | IWSDK/WebXR | **Install failed** (network fetching SDK) | none | — | n/a | L–M (session script) |
| mirror-therapy-main | Unity VR (465 MB) | Unity | Skipped (Unity, low value) | none | — | n/a | L |
| HandRehab-main | Unity hand angles | Unity C# | Skipped | none | — | n/a | L |
| neural-hand-main | Finger curl → servo glove | Python, Arduino | Skipped (hardware, legacy API) | none | — | n/a | L |
| freefocusgames-main | Brain games | Next.js 15 | Not run (large; cognitive games to port in Block 12) | AGPL (permission) | — | n/a | M |
| c-programming-games-main | Cognitive game concepts | Markdown + C | n/a | none | — | n/a | L |
| NRC-rehab-main (RAST-G@) | ST-GCN quality score | PyTorch 1.12, Py 3.7 | Not run (no data; ancient pins) | none | — | n/a | L–M |
| seq2seq_hrar-main | IMU primitive seq2seq | PyTorch | Not run (IMU data) | GPL-3 (permission) | — | n/a | L |
| intellirehabds-master | IRDS loader + EDA | Python | n/a (dataset not downloaded) | CC BY 4.0 | — | n/a | M |
| TRSPD-master | TRSP loader (Python 2 syntax) | Python 2 | n/a | none | — | n/a | M (labels) |
| rest-hands-main | Smart-glasses hand exercise recognition | Python, YAML | Not run (data request) | check | 98.55% recognition, 86.98% form, rep MAE 1.33 | Not attempted | M |
| AFLFP-main | Database EULA only | — | n/a | non-commercial | — | n/a | L |
| stroke-rehab-system-main | Skeleton project | Python | n/a | none | — | n/a | L |

## TRSP compensation study (stroke-compensation-transfer-eval on our local TRSP)
Command (on a build copy with `data/raw/trsp → references/datasets/trsp/data_new`, duplicate `robot/` excluded):
`python scripts/run_trsp_locked_study.py --dl-epochs 6 --n-boot 300` (authors' defaults are 12 epochs and 1,000 bootstrap
samples, so our numbers are a faster, slightly noisier rerun). Patient cohort P01–P09, leave-one-subject-out, subject-clustered
bootstrap 95% CIs. Full log: `docs/benchmark/results/trsp_scte/run.log`.

| Model | ShElev AUC | TrRot AUC | LnFwr AUC (n=2) | **Any compensation AUC** | False-alarm time (NC_Time) |
|---|---|---|---|---|---|
| Biomechanical rules, uncalibrated | 0.55 (0.36–0.73) | 0.73 (0.58–0.86) | 0.81 | **0.62 (0.44–0.76)** | 38.9% |
| Biomechanical rules, 30-frame per-patient calibration | 0.70 (0.53–0.91) | 0.74 (0.56–0.90) | 0.65 | **0.57 (0.42–0.73)** | 28.9% |
| ST-GCN (skeleton only) | 0.31 (0.19–0.38) | 0.74 (0.60–0.86) | 0.97 | **0.70 (0.51–0.83)** | 11.7% |
| Dual-stream biomech + ST-GCN | 0.66 (0.40–0.77) | 0.83 (0.70–0.91) | 0.85 | **0.70 (0.57–0.79)** | 10.8% |

**Reading:** on unseen stroke patients, no approach is reliable (best "any compensation" AUC ≈ 0.70 with wide CIs, and
event-level recall 0.37–0.62). Brief per-patient threshold calibration reduces false-alarm time but does not improve AUC.
Shoulder elevation is the hardest; trunk rotation the easiest. Forward-lean results rest on only 2 patients.
**Claim status:** the authors' conclusion ("brief patient-level threshold calibration did not rescue skeleton-based
compensation detection") is **reproduced** in direction on our machine.
**Implication for REGAIN:** (1) compensation feedback must be gentle coaching cues, never scores; (2) the M11 personal
model must beat these numbers using **therapist-labelled reps** (not just a short neutral baseline). This table is
the BM-PERS-1 baseline. (3) TRSP is Kinect 3D; webcam 2D landmarks will likely be worse; validate on webcam data.
