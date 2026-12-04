# Model card: MediaPipe landmarkers (third-party, Google)

- **Models:** pose_landmarker_lite/full/heavy, hand_landmarker, face_landmarker (float16, "latest" from Google storage,
  SHA-256 in `ml/models/SHA256SUMS`). Framework `mediapipe` / `@mediapipe/tasks-vision` (Apache-2.0; see model cards).
- **Use in REGAIN:** on-device landmarks only; frames never leave the device.
- **Measured:** CPU p50 pose lite/full/heavy 16/36/93 ms, hand 53 ms, face 26 ms (M1 Pro, Python). Close-up exercise
  videos: hand detection 96–100%, pose 26–56% (body out of frame).
- **External validity:** Track-UL (JMIR Rehab 2026) shoulder/elbow limits of agreement ≈ ±4–9° in stroke survivors.
- **Limitations:** finger mid-joint errors larger; pose needs upper body in frame; performance on darker lighting, older
  skin, and occlusion to be tested on our fixtures.
