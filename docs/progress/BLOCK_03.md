# Block 03 — Benchmark harness & model selection

## Outcome
A reproducible benchmark harness (`ml/`) now extracts MediaPipe landmarks for all 491 exercise clips and evaluates
repetition quality, compensation, dysarthria and runtime with group-aware splits. The central finding supports REGAIN's
differentiator: per-person models trained on a few labelled repetitions classify complete vs incomplete reps with AUC
0.94–1.00, against 0.54–0.77 for generic thresholds. On stroke patients (TRSP) personal models help modestly (0.67 vs 0.57)
but compensation remains unreliable, so it becomes a coaching cue. A population dysarthria detector (AUC 0.68) is not
good enough to show patients.

## What was built / changed
- `ml/pyproject.toml`, `ml/models/` (official MediaPipe models + `SHA256SUMS`, git-ignored binaries).
- `ml/bench/extract_landmarks.py`, `bm_exercise_videos.py`, `bm_pers1_trsp.py`, `bm_speech1_torgo.py`.
- `docs/benchmark/BENCHMARK_REPORT.md`, `MODEL_CARDS/` (3 cards), `results/` (JSON/CSV).
- ADR-0002 … ADR-0005. `docs/preliminary/AI_IMPLEMENTATION.md` filled with numbers.

## Decisions
ADR-0002 (MediaPipe Tasks, pose full default / lite low-end), ADR-0003 (upper-body + close-up framing),
ADR-0004 (personal quality models, compensation as cues), ADR-0005 (speech: personal trends + target-phrase scoring).

## Verification (actual runs)
- Landmark extraction: 491/491 clips (full), 40 lite, 40 heavy.
- Exercise benchmark (full): AUC RULE/POP/PERSONAL/BLEND per exercise as in report §2; confound control run.
- BM-PERS-1 TRSP: 6 evaluable patients; PERSONAL 0.67 (0.59–0.75).
- BM-SPEECH-1: 1,216 utterances, 11 speakers; AUC 0.68.
- Clean runtime: pose lite/full/heavy 16/36/93 ms p50, hand 53 ms, face 26 ms (CPU).

## Known issues / risks / skipped
- **Dataset bug found and fixed:** 10 files `04_02_00_*` exist in both Complete and Incomplete folders with the same name;
  filename completeness code is wrong for the Complete copies. Harness now labels from folders; ambiguous caches discarded.
- **Recording bias:** non-movement features alone reach AUC ≈ 0.8 → excluded from scoring; validate with interleaved recordings.
- Skipped: BM-PHRASE-1 (needs Indonesian recordings), BM-FACE-1 (no valid face dataset), browser/phone runtime and
  1.2.3 vs 1.3.0 (Block 07), RTMPose, WavLM features.
- Early runtime numbers in per-clip caches were inflated by CPU contention; use `results/runtime_python_cpu_m1pro.json`.

## Next steps & team decisions
- **Team recording session (1 hour) unlocks two benchmarks:** (a) 5–10 people saying 10 Indonesian target phrases clearly
  and with simulated slurring; (b) face exercises with neutral and simulated asymmetry; (c) interleaved complete/incomplete
  reps to test the recording-bias caveat. Use a consent form.
- Next: Block 04 (scaffold + Docker). For the 6 Dec deadline, `docs/preliminary/AI_IMPLEMENTATION.md` is ready to paste.
