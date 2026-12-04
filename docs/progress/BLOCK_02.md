# Block 02 — Deep audit of every reference repo and dataset

## Outcome
All 35 repos and 4 local datasets were inventoried; 15 repos were built or tested in isolated environments, and the
TRSP compensation study was re-run on our local data. Browser repos (HTV, neuros-rehab, CogniCare, reach-and-rise,
hand_ai) are healthy and are the best sources for REGAIN's front end. Two big warnings: several headline accuracy numbers
are invalid (evaluated on training data or leaky splits), and the legacy MediaPipe API used by nine repos can no longer
be installed. The TRSP rerun confirms compensation detection on unseen patients is weak (best AUC ≈ 0.70).

## What was built / changed
- `docs/audit/REPO_AUDIT.md`: cross-cutting findings, summary matrix (35 repos), TRSP study results.
- `docs/audit/DATASETS.md`, `docs/audit/LICENSES.md`, `docs/audit/HARVEST_MAP.md`.
- `docs/benchmark/results/trsp_scte/run.log`.
- `ml/audit/run_python_repo_tests.sh` (reproducible per-repo venv + pytest runner).
- Correction banner in `docs/04_REPO_DATASET_CATALOG.md`.

## Verification (actual results)
| Repo | Result |
|---|---|
| HTV-main | vitest 174/174 pass; `npm run build` OK |
| neuros-rehab-main | 12/12 pass; build OK (chunk > 500 kB warning) |
| game-based-rehab-system-main | 18/18 pass |
| reach-and-rise-main | 9/9 pass |
| hand_ai-master | `next build` OK (no tests) |
| rehabitation-main | 206 pass (`tests/`; `kinect_test.py` needs Windows-only pykinect2) |
| Hand-Rehab-AI-main | 60/60 pass |
| Facial-Stroke-Recognition-main | 6/6 pass |
| mmc-upper-limb-main | 26 pass, 1 skipped |
| rehab-glove-trainer-main | 28/28 pass |
| telerehab-hand-therapy-main | 200 pass, 2 fail, 9 errors (all require removed `mp.solutions`; ran on Python 3.11 with mediapipe 1.3.0) |
| dysarthria-main | lightweight suite 10/10 OK; full suite needs torch + frozen TORGO caches |
| stroke-compensation-transfer-eval-main | TRSP LOSO study ran to completion (6 epochs, 300 bootstraps) |
| mirror-hand-main | `npm install` failed (network error fetching the IWSDK packages) |

Dataset facts verified with ffprobe/pandas/diff (see `DATASETS.md`), e.g. `trsp/robot/data_new` is byte-identical to
`trsp/data_new`; exercise-video split is subject-independent; TORGO copy has 4,316 WAVs.

## Key findings
1. StrokeCare AI's 94.6% accuracy / 0.987 AUC was computed on all 3,715 images including training data, with an
   image-level split and no person IDs → not valid evidence. Its pipeline (quality guard, features, BE-FAST UX) is still valuable.
2. `mediapipe==0.10.14` is gone from PyPI (oldest available is 0.10.30); current is **1.3.0** (released 2026-12-03),
   previous stable 1.2.3. Same versions on npm `@mediapipe/tasks-vision`. Nine repos depend on the removed `mp.solutions`.
3. TRSP, unseen patients: best "any compensation" AUC ≈ 0.70 (dual-stream / ST-GCN); rules 0.62; brief calibration 0.57.
   Supports cue-not-score UX and motivates M11 with therapist-labelled reps.
4. No secrets committed; 11 repos deserialise pickle/joblib/torch checkpoints; a `cloudflared.exe` binary is bundled in one repo.

## Known issues / skipped
- Not run: Unity projects (HandRehab, mirror-therapy), hardware projects (neural-hand, MotionBridge), repos without data
  (FP-codebase, stroke-detection, Stroke_Rehab_System, NRC-rehab, rest-hands, seq2seq), freefocusgames (large build,
  porting happens in Block 12), Dysarthic-Speech (Colab-only), asr-dysarthria model download (Block 03).
- TRSP rerun used fewer epochs/bootstraps than the authors' defaults.
- Exercise-video dataset licence/provenance still unconfirmed (find the Mendeley DOI).
- `~/.npm` cache is root-owned on this machine (worked around with a private cache; fix with `sudo chown -R 501:20 ~/.npm`).

## Next steps & team decisions
- Choose MediaPipe 1.2.3 vs 1.3.0 by benchmark in Block 03 (lean toward 1.2.3 for demo stability unless 1.3.0 is clearly better).
- Block 03: build the benchmark harness; first targets BM-HAND-2/BM-POSE-2 on the exercise videos and BM-PERS-1 on TRSP.
- Team: confirm the exercise-video dataset source; fill `docs/permissions/README.md`.
