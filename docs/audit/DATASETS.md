# Dataset audit (Block 02, 2026-12-04)

Local copies live in `references/datasets/` (git-ignored). Scripts used: `ml/audit/`.

## 1. Upper-limb stroke rehabilitation exercise videos (`upper-limb-exercise-videos/`)
- **Content:** 491 MP4 clips, HEVC, 960×540, ~29.85 fps; total 6,597 s (mean 13.4 s, min 0.9 s, max 28.0 s).
- **Structure:** `Exercise/<n_Name>/{Complete,Incomplete}/{Train,Test}/SS_EE_CC_RR.mp4`.
  Decoded filename: `SS` subject (01–10), `EE` exercise (01–04), `CC` completeness (01 = complete, 00 = incomplete),
  `RR` repetition index.
- **Classes:** Lifting an Object 62/61 (complete/incomplete), Extending the Elbow 60/67, Lifting the Wrist 60/61,
  Opening the Hand 60/60.
- **Split:** subject-independent already. Train subjects 01–06; test has **one held-out subject per exercise**
  (07, 08, 10, 09 respectively). One test subject is too few for a stable estimate → Block 03 uses
  **leave-one-subject-out** over all subjects and reports the official split separately.
- **Subjects:** volunteers (per ideation: Mendeley dataset of volunteers), not stroke patients. **Provenance & licence
  still to confirm** (find the Mendeley Data DOI; Mendeley datasets are usually CC BY 4.0).
- **Fake camera:** converting 5 s to 640×360 30 fps `.y4m` works with ffmpeg 9.1 but weighs ~49 MB (~10 MB/s).
  Generate fixtures at test time into a cache; never commit them.
- **Uses:** BM-HAND-2, BM-POSE-2 (rep counting, complete vs incomplete), golden tests, E2E fake camera, exemplar videos for M6.

## 2. Toronto Rehab Stroke Pose (`trsp/`)
- **Content:** Kinect v2 skeletons, 25 joints × xyz per frame (`Joint_Positions.csv`, one joint per row; frames = rows/25),
  frame-level labels (`Labels.csv`). Subjects H01–H10 (healthy) and P01–P09 (stroke), 300 files in `data_new/`.
- **Duplicate:** `trsp/robot/data_new` is **byte-identical** to `trsp/data_new` → exclude it (otherwise every sample is
  counted twice and any random split leaks).
- **Tasks:** reaching forward-back (`Rch_Fwr_Bck`) and side-to-side (`Rch_Sd2Sd_Bck`), left/right, plus healthy
  participants' **simulated** compensations (`_LnFwr`, `_ShElev`, `_TrRot`).
- **Labels:** 1 = no compensation, 2 = shoulder elevation, 3 = trunk rotation, 4 = trunk forward lean
  (mapping confirmed in `stroke-compensation-transfer-eval/src/datasets/loaders.py`). Frame counts across all files:
  51,800 / 5,278 / 9,053 / 4,714, i.e. heavily imbalanced (74% no compensation).
- **Uses:** BM-COMP-1, BM-PERS-1 (per-patient calibration with k labelled reps under LOSO).
- **Terms:** check the Kaggle page and the original paper (Dolatabadi et al. 2017); cite both.

## 3. Dysarthria & non-dysarthria speech, Kaggle TORGO derivative (`dysarthria-torgo-kaggle/`)
- **Content:** 4,316 WAV files (not 8.8k; the rest are transcripts and other files) from 13 speaker folders.
  Dysarthric: F01 (132), F03 (577), M03 (250), M04 (24), M05 (380); **F04 and M01 folders contain no WAV**.
  Control: FC01 (164), FC03 (612), MC01 (657), MC02 (326), MC03 (696), MC04 (498).
- **Effective size:** 5 dysarthric vs 6 control speakers → evaluation must be **speaker-level** (leave-one-speaker-out);
  confidence intervals will be wide. English only.
- **Quirk:** `data_with_path.csv` contains absolute Kaggle paths (`/kaggle/input/...`); rewrite to local paths.
- **Uses:** BM-SPEECH-1 (detection), BM-SPEECH-2 and BM-PHRASE-1 (EN side). Note: the HF model in `asr-dysarthria` was
  trained on TORGO, so evaluating it on these files is contaminated (not a valid test).
- **Terms:** TORGO's original terms (University of Toronto) apply; cite Rudzicz et al.

## 4. MUSED-I sEMG (`mused-i/`)
- **Content:** 8 `.xlsx` files (README says CSV; actual files are Excel): healthy subjects 3/4/6-DOF (wide format,
  10 columns per subject block: "subject 1", "subject 2", …) and two stroke patients (patient_2 only 3-DOF, in two files).
- **Uses:** P2 only: EMG game simulator for M13 (no sEMG hardware planned).
- **Terms:** check the Kaggle source licence.

## 5. Inside reference repos
- **Facial-Stroke-Recognition `backend/ml_pipeline/dataset/`:** 3,749 images (Stroke 1,249 / NonStroke 2,500) with YOLO-style
  `.txt` labels, described as "Kaggle Clinical Dataset (Annotated Facial Images for Stroke)". File names (`img_0023.jpg`)
  carry **no person ID**, so a person-level split is impossible as shipped → any accuracy from it is suspect. Find the
  original Kaggle dataset to see if identities can be recovered.
- **FP-codebase** expects AFLFP (normal) + YFP (palsy); data not included.
- **Stroke_Rehab_System** expects `datasets/Ready_Dataset`; data not included.

## Still to obtain (Block 03, if time allows)
REHAB24-6 (Zenodo, CC BY-NC), IntelliRehabDS (Zenodo, CC BY 4.0), KIMORE, YFP, REST-HANDS, Roboflow cup/spoon/bowl and
hand-gesture sets, and a small team-recorded Indonesian speech set (clear vs deliberately slurred, consented, labelled as simulation).
