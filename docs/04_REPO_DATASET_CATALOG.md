# 04 — Catalog of reference repos, datasets, and papers

> **Block 02 update:** verified results (tests run, licences, invalid claims, dataset facts) are in
> `docs/audit/REPO_AUDIT.md`, `docs/audit/LICENSES.md`, `docs/audit/DATASETS.md`, `docs/audit/HARVEST_MAP.md`. Where this
> catalog disagrees with them, the audit wins. Key corrections: StrokeCare's 94.6% is evaluated on training data;
> TORGO copy has 4,316 WAVs from 11 usable speakers; MUSED-I files are `.xlsx`; the exercise-video split is
> subject-independent; `mediapipe==0.10.14` / `mp.solutions` is no longer installable.

Compiled from a first-pass inventory (READMEs, file types, model files, license files) on 2026-12-04.
Raw inventory: `appendix/raw_repo_inventory.txt`. **Everything here is a first impression.** Block 02
must verify licenses, run what can run, and reproduce or refute every claimed metric.

**Reuse policy (team decision):** the owners of these repos gave the team permission (private chat) to use
and develop their work. Code, models, assets, and ideas from every repo below **may be copied, ported and
adapted** into REGAIN, with credit in `CREDITS.md` and the permission evidence in `docs/permissions/`.
The licence column is kept for attribution and for spotting **third-party** data/models inside a repo whose
terms come from someone else (record those, flag them, do not block prototype work).

## A. Hand rehabilitation

| Repo | What it is | Stack | License (first pass) | Harvest for REGAIN |
|---|---|---|---|---|
| `HTV-main` (ReMotion) | Hand-movement visualisation, calibration (neutral → comfortable spread), 3D replay vs reference ghost, voice coach (ElevenLabs), journal, Remotion | Vite + TS + MediaPipe Tasks (hand, pose), Node server | None found | Exercise-definition model (`src/lib/exercises.ts`), palm-normalised 3D frame, stable-capture rule (1.2 s), honest measurement wording, journal/compare UX |
| `Hand-Rehab-AI-main` | Multimodal post-surgical hand monitoring: CV + patient-diary NLP (GloVe/LSTM), SHAP, Flask, 60 tests | PyTorch, Flask, MediaPipe JS | **MIT** | Diary-NLP idea for symptom free-text (adapt to Indonesian), test discipline, `.pt` models to audit |
| `hand_ai-master` | Physician calibrates exercise by demo → thresholds → patient scored on ROM, speed, smoothness, completion; CSV/PDF reports | Next.js, Prisma/Postgres, MediaPipe tasks-vision | None found | Therapist-calibrates-exercise workflow, hysteresis rep FSM (`src/lib/handMetrics.ts`), per-rep report |
| `HandRehab-main` | Unity 6 hand tracking, MCP/PIP/DIP flexion, zero calibration | Unity C#, MediaPipeUnityPlugin | None found | Joint-angle definitions only |
| `Therapeutic-Hand-Rehab-Game-main` | Pinch-to-grab ball sorting game, EMA tremor damping, hysteresis, 3 levels, CSV logs | Python, pygame, MediaPipe | None found | Tremor damping + dual-threshold pinch, difficulty design for stiff hands |
| `AI-Assisted-CV-System-for-Hand-Rehab-Monitoring-main` | Index-finger PIP angle, reps, ROM, ML next-session ROM prediction | Streamlit, MediaPipe, sklearn `.pkl` | None found | ROM-trend prediction concept (check if the model is meaningful or trained on synthetic data) |
| `rehab-glove-trainer-main` | Healthy-hand reference (3 takes averaged), per-finger error in % hand size, stall-triggered glove assist, SQLite | PySide6, MediaPipe | None found | **Healthy-hand reference averaging**, hand-size normalisation, info-icon plain-language explanations |
| `telerehab-hand-therapy-main` | Thesis app: per-patient calibration, Butterfly Garden + Open/Close games, clinician reports, demo camera | PyQt, MediaPipe 0.10.14 | All rights reserved; **owner permission obtained** | Simulated demo hand, wobble-pauses-timer, per-patient calibration, Butterfly Garden / Open-Close games, clinician reports |
| `neural-hand-main` | MirrorHand: finger curl → servo glove (Arduino), mirror therapy | Python, Arduino | None found | Normalised curl metric (0 open … 1 closed). Hardware is out of scope |
| `mirror-hand-main` | Meta Quest mirror therapy: healthy hand drives reflected hand, 3-minute session, pain question | IWSDK/WebXR, TS | None found | Session script (choose hand → mirror → finger touches → reach → own turn → one question → summary). Translate to 2D mirror mode |
| `remorehab-main` | Browser mirror therapy (mirror across midline), paced sets with audio, phone-VR stereo headset | Vanilla JS, Python STL generator | **MIT** | **2D mirror-mode rendering**, paced sets, localStorage log; MIT so code is reusable |
| `mirror-therapy-main` | Unity VR mirror therapy (465 MB) | Unity | None found | Low value; reference only |
| `rest-hands-main` | REST-HANDS: egocentric smart-glasses exercise recognition (98.55%), form (86.98%), rep MAE 1.33 | Python, YAML configs | Check | Benchmark targets & methodology for exercise recognition / form / rep counting |

## B. Upper limb, posture, compensation

| Repo | What it is | Stack | License | Harvest |
|---|---|---|---|---|
| `Stroke_Rehab_System-main` | React Native app + FastAPI; LSTM form classifier per exercise (`.pth` ×4), RF recommender, Docker Compose, JWT | PyTorch, FastAPI, MediaPipe Pose | None found | **Closest to REGAIN's backend shape**: exercise catalog, recommender, auth guard, compose. Audit LSTM accuracy & split |
| `rehabitation-main` | 12 clinical exercises, 27 games, Kinect/webcam/simulator, SPARC/LDLJ smoothness, compensation flags | Python + web, MediaPipe Pose | None found | **Smoothness metrics (SPARC, LDLJ)**, compensation checks, simulator source, game-to-movement mapping |
| `game-based-rehab-system-main` (CogniCare) | Browser games: reach, arm raise, two-hand catch, trace path, balance, memory, daily tasks; therapist flow; local data | Vanilla JS ES modules, MediaPipe (vendored) | None found | Game catalogue for arm + cognition + ADL, pain/tiredness prompts, personal-range calibration |
| `reach-and-rise-main` | Therapist-programmed elbow flexion/extension games; 250 ms dwell rep counting; versioned prescriptions | Node 22, MediaPipe Pose Lite | **MIT** | **Rep-cycle with dwell + smoothing + reset on tracking gaps**, prescription versioning, role separation |
| `MotionBridge-main` | Pose → per-joint 6-state Kalman + Mahalanobis outlier rejection → motion amplification, game | Python, pygame, ESP32 IMU/EMG | None found | **Kalman smoothing idea**, motion amplification for very weak movements (motivating partial reps) |
| `mmc-upper-limb-main` | How trustworthy are webcam upper-limb measures? Alt Murphy drinking-task measures, Bland–Altman/ICC vs mocap, REHAB24-6 | Python | **MIT** | **Clinical measure definitions (movement time, movement units, trunk displacement, elbow extension, shoulder elevation)** and the validation methodology |
| `stroke-compensation-transfer-eval-main` | Rigorous study: skeleton compensation detection, LOSO, leakage audit, calibration did not rescue performance | Python, RF/GBDT/MLP, ST-GCN | **MIT** | **Honest-evaluation template**, causal biomechanical indicators, TRSP/IRDS loaders. Lesson: compensation detection is hard, so present it as cues, not verdicts |
| `NRC-rehab-main` (RAST-G@) | ST-GCN with attention, predicts therapist score (0–50) from skeleton | PyTorch 1.12 | Check | Movement-quality scoring architecture (if a dataset fits) |
| `stroke-rehab-system-main` | Early-stage MediaPipe Pose skeleton | Python | None found | Little value |
| `seq2seq_hrar-main` (PrimSeq) | Seq2seq functional primitive identification from IMU | PyTorch | GPL-3.0; owner permission obtained | Functional-primitive counting (dose) |
| `intellirehabds-master` | IntelliRehabDS loader + EDA (Kinect gestures, correctness labels) | Python | CC BY 4.0 (stated in README) | Dataset loader for form-correctness training/benchmark |
| `TRSPD-master` | Toronto Rehab Stroke Pose dataset notes + loader | Python | Check dataset terms | Loader for the local `archive/` data |

## C. Face

| Repo | What it is | Stack | License | Harvest |
|---|---|---|---|---|
| `Facial-Stroke-Recognition-main` (StrokeCare AI) | Facial screening with quality guard, 468-landmark asymmetry features, SHAP, LR/SVM/RF/XGBoost, baseline tracking, BE-FAST, doctor portal, PDF reports | React 19, FastAPI, SQLAlchemy, MediaPipe | None found | **Most complete face pipeline**: quality guard, IOD normalisation, asymmetry features, baseline concept, BE-FAST flow. Audit model accuracy and split (contains ~3.7k images; check provenance/licence) |
| `stroke-detection-main` | Face droop classifier; README admits the earlier 94% was person-leakage and re-splits by person | MediaPipe Tasks, sklearn, optional ResNet-50 | None found | **Leakage lesson**, StratifiedGroupKFold by person |
| `FP-codebase-repo-main` | Facial paralysis screening, mesh rendering + ResNet50, LOSO across 64 subjects | PyTorch, MediaPipe | None found | Mesh-representation idea, LOSO protocol, threshold calibration |
| `AFLFP-main` | Facial palsy landmark database (access by application) | — | **Database itself: non-commercial EULA from the original authors, access by email request** | Request access if useful for BM-FACE; the repo permission does not cover the database |
| `neuros-rehab-main` (Neuros) | **Voice-first** stroke coach for hand + face/mouth; healthy side sets the target; 6 Indian languages; voice setup; browser only | React 19, Vite, MediaPipe tasks-vision 0.10.34, Web Speech API | None found | **Closest to REGAIN's UX vision**: voice-first onboarding, voice command intents, healthy-side target, mouth exercises (smile/kiss/open/lips-to-side). Port and adapt for ID/EN |

## D. Speech

| Repo | What it is | Stack | License | Harvest |
|---|---|---|---|---|
| `asr-dysarthria-main` | wav2vec2-large-xls-r-300m fine-tuned on dysarthric speech; ONNX export; browser web app | PyTorch, ONNX, TS web app | Check (HF model card too) | **On-device dysarthric ASR via ONNX in browser** (English). Candidate for EN intelligibility scoring |
| `Dysarthic-Speech-master` | HuBERT-base + LoRA binary dysarthria detection on TORGO with speaker-independent split | Colab notebooks | None found | Speaker-independent split recipe, LoRA head |
| `dysarthria-main` | Research series V4–V10: frozen WavLM Base + speaker-attention head; balanced acc ≈ 0.85 reported; reproducibility audit | Python, notebooks | None found | **Strongest methodology**: frozen SSL features + small head, speaker-level evaluation, thresholds. Benchmark baseline |

## E. Cognition and games

| Repo | What it is | License | Harvest |
|---|---|---|---|
| `freefocusgames-main` | Next.js brain games (Dual N-Back, Schulte, Stroop, reaction time, digit span, sequence memory), i18n | AGPL-3.0; owner permission obtained | Port games (visual search, Schulte, Stroop, digit/sequence memory, reaction time) and adapt to large targets + ID/EN |
| `c-programming-games-main` | Concept doc for cognitive games after stroke (pattern memory, target finding, visual tracking) | None found | Game concepts and metrics |

## F. Local datasets (in project root now; move under `references/datasets/`)

| Folder | Dataset | Content | Use in REGAIN | Terms |
|---|---|---|---|---|
| `archive/` | **Toronto Rehab Stroke Pose (TRSP)**, Kaggle | Kinect v2 25-joint skeletons, 9 stroke patients (P01–P09) + 10 healthy (H01–H10), robot-assisted reaching tasks, compensation labels. `robot/data_new` duplicates `data_new` | Compensation-detection benchmark (pose → trunk lean, shoulder hiking) | Check Kaggle page / paper terms |
| `archive-2/` | **MUSED-I** sEMG | Upper-limb sEMG, healthy (3/4/6-DOF) + 2 stroke patients, `.xlsx` | P2 only (no sEMG hardware in REGAIN). Possible slide on future wearables | Check source licence |
| `archive-3/` | **Dysarthria & Non-Dysarthria speech** (TORGO-derived, Kaggle) | ~8.8k WAV + transcripts, speaker folders (F01, FC01, M01…), `data_with_path.csv` (Kaggle paths need rewriting) | Speech benchmark with **speaker-independent** split | TORGO terms; English only |
| `An upper limb stroke rehabilitation exercise video/` | Upper-limb stroke exercise videos | 491 MP4, 4 exercises (lifting an object, extending the elbow, lifting the wrist, opening the hand) × Complete/Incomplete | **Ground truth for rep counting and completeness classification; fake camera feed for E2E tests and the demo mode** | Find and record the source & licence |

Paper in root: `s41597-026-07252-w.pdf`, *A Virtual Reality Dataset to Support Hand Action Observation in
Rehabilitation and Motor Learning Studies* (Sci Data 2026, open access): 33 upper-limb gestures chosen
with physiotherapists, mocap + Unity animations. Use it for the **action-observation module (M6)** exercise
list and as clinical justification. Check whether its assets are downloadable and under what licence.

## F2. Additional sources found during ideation (download/evaluate in Block 02)
| Source | Use |
|---|---|
| **ReminiCare** (`mantayuana/reminicare` on GitHub, verify URL): Next.js + MediaPipe Pose + Supabase + Gemini, rule-based trunk-lean / shoulder-hike cues with Indonesian voice, physio dashboard | Closest Indonesian competitor/reference: reuse patterns, beat its gaps (only 2 movements, no speech, accuracy unmeasured) |
| **REST-HANDS** dataset (egocentric stroke hand exercises) | Hand exercise recognition/form/rep benchmark (viewpoint differs from webcam) |
| **KIMORE** (78 subjects, 34 patients) | Movement-quality reference with clinical scores |
| **YouTube Facial Palsy (YFP)**, Kaggle mirrors | BM-FACE-1 |
| **Roboflow**: rehab-like hand gestures (~2,098 images, open palm), facial paralysis sets, spoon/bowl/cup object sets | Gesture sanity checks; **object detection for ADL tasks (cup, spoon)** |
| **RAWDysPeech** | Extra dysarthric speech data |
| **AphasiaBank** (access by request) | Aphasia task design and evaluation |
| **StrokeRehab IMU** (simtk PrimSeq) | Dose/primitive counting reference |
| Rehab Ranger, Sync (Coglix Labs), HandRehab AI, nyra therapy | Competitor analysis only |

## G. External candidates Claude Code should evaluate (not downloaded yet)
Research what is current and best. Starting list only:
- **Vision (browser):** MediaPipe Tasks Vision (Hand/Pose/Face Landmarker, face blendshapes), RTMPose /
  RTMW / RTMO (OpenMMLab, Apache-2.0) via ONNX Runtime Web (WebGPU/WASM), MoveNet/BlazePose (TF.js).
- **Pose lifting / 3D:** MediaPipe world landmarks vs. lifting models; check cost/benefit.
- **ASR (Indonesian + English):** Whisper family (incl. distilled/turbo, whisper.cpp / transformers.js),
  wav2vec2/XLS-R Indonesian fine-tunes, MMS; cloud fallbacks. Measure WER on elderly/dysarthric speech if any
  Indonesian data exists; otherwise disclose.
- **Speech features:** openSMILE eGeMAPS, Praat/parselmouth (speech rate, jitter, shimmer, HNR, DDK).
- **TTS (ID/EN):** Web Speech API voices per platform vs. open models (e.g. Piper, MMS-TTS) for consistency.
- **LLM:** a provider interface; evaluate Claude (e.g. `claude-sonnet-5-5`, `claude-haiku-5-5`) and others for
  Indonesian quality, safety, latency, cost; template fallback when offline.
- **Datasets to consider:** REHAB24-6 (CC BY-NC), IntelliRehabDS (CC BY 4.0), NTU repetitive mocap,
  UI-PRMD, KIMORE, YouTube Facial Palsy (YFP), UASpeech/TORGO. Record licences; non-commercial data is fine for
  benchmarking but must be disclosed.
