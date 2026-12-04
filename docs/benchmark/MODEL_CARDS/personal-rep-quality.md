# Model card: personal repetition-quality model (M11)

- **Intended use:** score whether a patient's repetition of a prescribed exercise reached the therapist-defined target,
  using a model trained on that patient's own repetitions labelled by their therapist. Coaching aid, not a diagnosis.
- **Inputs:** per-repetition kinematic features from on-device MediaPipe landmarks (ranges/percentiles of joint angles,
  hand openness, wrist rise, speed). Excludes non-movement features (clip length, detection rates).
- **Model:** standardised logistic regression; optionally blended with a population model (training weight ×10 for own reps).
- **Evidence:** public upper-limb exercise videos (10 healthy volunteers): AUC 0.94–1.00 vs generic threshold 0.54–0.77 and
  population model 0.69–0.97 (BENCHMARK_REPORT §2). TRSP stroke patients, compensation: AUC 0.67 vs 0.57 population (§3b).
- **Limitations:** volunteers simulated incomplete reps; dataset recording bias (non-movement features reach AUC ≈ 0.8);
  needs ≥ 2 examples of each class from the patient; not validated on stroke patients' webcam data.
- **Safeguards:** abstain when predicted probability is within an uncertainty band or quality gate fails; therapist reviews
  abstained reps; retrain on drift.
