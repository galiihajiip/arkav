# Model card: action-observation similarity (exemplar vs attempt)

**What it is:**
- A comparison, not a learned model; there are no trained parameters.
- **Arm features:** wrist and elbow relative to the moving shoulder, in shoulder widths, with x signed outward from
  the body.
- **Hand features:** openness and height.
- **Processing:** each series is made relative to its starting posture, trimmed to the movement, and resampled to 48
  points.
- **Distance:** DTW (20% band), mean cost along the path.
- **Score:** a logistic mapping to 0–100% "like the example", plus the movement size relative to the exemplar.
- **Code:** `packages/vision/src/aot.ts` (also run by `ml/bench/bm_aot1.ts`).

**Use:** encouragement after an action-observation try ("72% like the example; movement size 60% of the example").

**Not intended:**
- grading;
- deciding whether a movement is "correct";
- comparing people;
- any clinical decision.

**Exemplars:**
- **VR-AOT** (Sci Data 2026; Zenodo 10.5281/zenodo.15879945, CC BY 4.0): 8 seated gestures × both arms. Shown as
  avatar video plus landmarks.
- **Upper-limb exercise video dataset:** 4 hand exercises as landmarks only.
- **Team recordings:** consented; added with `build_aot_exemplars.py --team`.

**Evaluation:** BM-AOT-1, BENCHMARK_REPORT §12; every pair comes from different people or the other arm.

| | AUC right vs wrong movement | Median similarity, same / different |
|---|---|---|
| Hand features, people (4 exercises) | 0.78 (0.66–0.95 per exercise) | 94% / 4% |
| Arm features, VR-AOT avatar (33 gestures) | 0.975 (optimistic: same performer) | 96% / 3% |

Size ratio, complete vs incomplete repetitions: AUC 0.70–0.88.

**Known limits:**
- **No data from stroke survivors yet.**
- **Wrong gestures can score high:** 10% of wrong arm gestures score ≥ 58%.
- **Small wrist movements are hard to tell apart** (AUC 0.66).
- **Attempts smaller than 15% of the exemplar** show "no movement seen yet" instead of a score.
- **Arm features need shoulders in view.**
