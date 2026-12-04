# BLOCK 03 — Benchmark harness & model selection

Goal: choose the best model/method for each REGAIN task **with numbers**, following `docs/06_BENCHMARK_PROTOCOL.md`.
Candidates come from Block 01 (`docs/research/CANDIDATES.md`) and Block 02 (`docs/audit/HARVEST_MAP.md`).

## Build
- `ml/` benchmark harness, runnable with `make bench` and as a Docker Compose `bench` profile (CPU by default; use
  Apple Silicon/MPS or CUDA when available). Deterministic seeds, cached landmarks, results as CSV/JSON.
- A **shared kinematics package** (language of your choice, but the live browser must run the same logic: either
  TypeScript used by both via Node in the harness, or a spec + golden-test vectors that both implementations pass).
- Landmark extraction from the exercise videos for every candidate tracker; cache to disk.
- Ground-truth annotation helper for rep counts and completeness on the exercise videos (a small local tool or
  script). Label a representative subset if labels do not exist; document the procedure and inter-rater check if
  two teammates label.

## Run (minimum: BM-HAND-1/2, BM-POSE-1/2, BM-COMP-1, BM-FACE-1, BM-SPEECH-1/2, BM-RT-1, plus BM-PERS-1 and BM-PHRASE-1)
- **BM-PERS-1 (the differentiator):** per-patient model trained on a few labelled reps (k-NN / LR / small GBDT on
  angle-distance features, optionally blended with a population model) vs generic thresholds vs population-only models,
  under leave-one-subject-out with k labelled reps from the held-out subject (k = 0, 3, 5, 10). Use TRSP, IntelliRehabDS,
  and the exercise videos. Report honestly even if it does not win; include the abstain-when-uncertain trade-off curve.
- **BM-PHRASE-1:** target-phrase scoring ("aku sayang kamu" etc.): compare free ASR + edit distance vs constrained
  decoding / forced alignment / pronunciation-assessment approaches, on TORGO (EN) and a small Indonesian set recorded by
  the team (clear vs deliberately slurred, labelled as simulation).
- Include **simple baselines** (thresholds, logistic regression on hand-crafted features). They often win on small data
  and are easy to explain to judges.
- Runtime tests in real browsers (Playwright on Chromium/WebKit, plus manual phone runs documented by a teammate).
- Error analysis: show failure cases (frames/clips) and why.

## Deliver
- `docs/benchmark/BENCHMARK_REPORT.md` with tables, charts (saved PNG/SVG), confidence intervals, the winner per task,
  and the reasoning (accuracy vs speed vs licence vs on-device feasibility).
- `docs/benchmark/MODEL_CARDS/` for every chosen model.
- ADRs: one per task decision.
- `docs/preliminary/AI_IMPLEMENTATION.md`: a judge-friendly explanation of which AI is used where and **why AI is
  essential there** (rubric: *Rancangan Implementasi AI*), plus honest limitations.
- Update the PRD success-metric targets if the evidence says they are unrealistic or too easy.

Be candid when a task cannot be done reliably (e.g. compensation detection, or dysarthria scoring for Indonesian).
Recommend how the product should degrade gracefully (cues instead of verdicts, hide the score, show trend only).
Follow `prompts/_REPORT_FORMAT.md`.
