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

## Block 12B update (ADR-0016)
- **In the app:** `packages/vision/src/personalLoop.ts`: training from therapist labels (complete = 1; incomplete and
  compensation = 0), leave-one-out estimates shown to the therapist, a population prior blended in logit space with
  α = n/(n + 8) only where the prior generalised (LOSO AUC ≥ 0.75: lift_object, extend_elbow, lift_wrist; not
  open_hand), abstain bands 0.15 / 0.30 and an "unfamiliar" distance gate (RMS z > 4), nearest-example and feature
  explanations, drift check (≥ 8 recent reps).
- **Reproduced in the browser code:** personal AUC 0.947 / 0.993 / 0.970 / 0.995; population 0.802 / 0.970 / 0.902 /
  0.673; accuracy on scored reps 0.95 / 0.99 / 0.95 / 0.99 vs 0.90 / 0.95 / 0.93 / 0.96 on all (BENCHMARK_REPORT §13a).
- **Still not validated** on stroke survivors' webcam repetitions labelled by a therapist.

