# BLOCK 02 — Deep audit of every reference repo and dataset

Goal: for **every** folder in `references/repos/` and `references/datasets/`, know exactly what it is, whether it
runs, whether its claims hold, what licence governs it, and what REGAIN should take from it. Start from
`docs/04_REPO_DATASET_CATALOG.md` (first-pass, may be wrong) and correct it.

## For each repo
1. **Licence & permission** (owners gave permission for reuse; still record the licence for credits, and list any
   third-party data/models inside the repo with their own terms): find the real licence (LICENSE file, package.json, README, headers, model cards for bundled models such
   as `.task` files, `.pth`, `.pkl`, and HF models). Classify: permissive / copyleft / non-commercial / none / restrictive.
2. **Structure & quality**: architecture, key modules, tests (and whether they pass), code health, last-commit hints.
3. **Run it** where feasible, inside Docker or an isolated venv/node_modules **outside** `references/` (copy to a scratch
   build dir; do not modify the original). Use simulators/demo modes or our datasets as camera input. Record exact commands,
   result, and blocking issues. Time-box each repo (stop at ~30–45 min of effort if blocked; record why).
   Skip heavy items that do not matter (e.g. Unity VR projects) with a written reason.
4. **Claims vs reality**: list every quantitative claim (accuracy, AUC, MAE, FPS…). For bundled models, evaluate them
   on our local data where possible. Check the split method; flag leakage. Mark each claim
   reproduced / partially / not reproducible / not attempted (with reason).
5. **Harvest**: concrete ideas, algorithms, exercise definitions, UX patterns, and code to
   reuse. Rate value for REGAIN: High / Medium / Low.
6. **Security & safety notes**: hard-coded secrets, unsafe deserialisation (pickle/joblib from unknown sources),
   medical overclaims.

## For each dataset
Content, size, subjects, labels, format, quality issues (e.g. TRSP duplicate `robot/data_new`, Kaggle absolute paths
in `data_with_path.csv`), licence/terms and provenance (find the original source and paper), and how it maps to a
REGAIN benchmark. For the exercise-video dataset, find its origin and licence; convert a few clips to `.y4m` and
verify Chrome can play them as a fake camera (`--use-file-for-fake-video-capture`).

## Deliver
- `docs/audit/REPO_AUDIT.md`: one section per repo with the fields above; a summary matrix at the top
  (repo × {domain, runs?, licence, best claim, reproduced?, value}).
- `docs/audit/LICENSES.md`: what we may copy, what we may only learn from, attribution text.
- `docs/audit/DATASETS.md`.
- `docs/audit/HARVEST_MAP.md`: PRD module (M0–M10) → best sources → what exactly to take.
- `ml/audit/` scripts used, so the audit is reproducible.
- Corrections to `docs/04_REPO_DATASET_CATALOG.md`.

Parallelise across repos with subagents if that is faster; keep the final write-up consistent.
Follow `prompts/_REPORT_FORMAT.md`.
