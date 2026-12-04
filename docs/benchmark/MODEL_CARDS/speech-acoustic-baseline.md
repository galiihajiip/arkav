# Model card: acoustic dysarthria baseline (research only, not shown to patients)

- **Data:** TORGO (Kaggle copy), English, 11 speakers. **Model:** logistic regression / gradient boosting on 59 librosa
  features. **Result:** leave-one-speaker-out utterance AUC 0.68, 8–9/11 speakers correct.
- **Decision:** not deployed as a detector. The same acoustic features power practice metrics and personal trends.
- **Limitations:** English only; tiny speaker count; mild dysarthria missed.
