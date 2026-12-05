# Model card: REGAIN face check (change from personal baseline) and face-exercise symmetry

**What it is:** a rule-based comparison with no learned weights.
- Code: `packages/vision/src/face.ts`; Python twin `ml/bench/face_features.py`.
- Input: MediaPipe Face Landmarker (478 landmarks + 52 blendshapes), front camera, on the device.
- Process: features are taken from six guided expressions. Each is compared with **the same person's** earlier checks
  as z-scores with noise floors.
- Outputs: `first`, `similar`, `different`, `much_different`, plus the facial regions that changed most.

**Intended use:**
- A quick self-check that adds to the BE-FAST education path.
- Surfacing a large change to the person and the care team.
- In exercises: a weaker-÷-stronger symmetry meter for motivation and for the therapist's trend.

**Not intended:**
- Diagnosing stroke, Bell's palsy or anything else.
- Ruling stroke out.
- Comparing one person with others.
- Use without a prior baseline.

The UI never says "normal". The face menu always offers "Sudden facial droop? Call 119 now".

**Evaluation (BM-FACE-1, `ml/bench/bm_face1.py`):**
- Data: Kaggle "Annotated Facial Images for Stroke Classification" (CC BY-SA 4.0), 3,749 images (3,715 with a face).
- Grouping: the dataset has no person IDs, so near-duplicate images were grouped into 1,383 pseudo-subjects (dHash
  with union-find).
- Results:

| Analysis | AUC |
|---|---|
| Logistic regression on asymmetry features, random 5-fold | 0.957 |
| Same, GroupKFold by pseudo-subject | 0.954 |
| Untrained rule (sum of z) | 0.787 |
| `mouth_v` alone / `bs_frown` alone / `eye` / `bs_cheek` | 0.919 / 0.916 / 0.73 / 0.70 |
| **Image properties only (size, aspect), no face features** | **0.857** |
| Head yaw only | 0.364 |

**Why these numbers are not a claim of accuracy:**
- The two classes come from different sources. Image properties alone nearly separate them.
- Pseudo-subjects cannot catch the same person in different photos.
- The images are photos, not live video of the same person over time.

The benchmark tells us **which features carry asymmetry** (mouth-corner height and the frown blendshape), not how well
REGAIN detects stroke. That is why REGAIN does not use a population score.

**Limitations and open validation:**
- No longitudinal data from real users (the setting the personal baseline is designed for).
- No checks yet on glasses, headscarves, beards, dark skin in poor light or phone cameras.
- Blendshapes are less reliable on faces with existing palsy.

These need consented recordings (team to-do).
