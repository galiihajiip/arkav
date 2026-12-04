# BLOCK 12B — Personal models (differentiator), ADL with real objects, extra therapy tools

Read `docs/10_IDEATION_DECISIONS.md` first. This block builds PRD modules M11–M13.

## M11 — Therapist-calibrated personal models (REGAIN's main differentiator)
- **Calibration session (therapist view, remote or in person):** the patient performs N reps; the therapist tags each
  rep as correct / compensation type / incomplete on a simple replay timeline (landmark replay, not video upload by default).
- **Per-patient model:** use the BM-PERS-1 winner (e.g. k-NN / logistic regression on angle-distance features,
  blended with a population model). Train in the browser or worker; store versioned per patient and exercise.
- **Abstain when uncertain:** below a confidence threshold, show no score, give a neutral cue, and queue the rep's feature
  recording for therapist review. Therapist labels feed back into the model (active learning loop).
- **Drift:** detect when the patient's movement distribution shifts (improvement or decline) and prompt recalibration.
- Explain in the therapist UI why a rep was judged (nearest labelled examples, key features).

## M12 — ADL tasks with real household objects
- Tasks: lift an empty plastic cup to the mouth, scoop with a spoon from a bowl, move an object between two places on a table.
- Object detection for cup/spoon/bowl (evaluate options: MediaPipe Object Detector, YOLO-family ONNX in the browser,
  Roboflow-trained models from the datasets in the catalog), fused with hand + pose landmarks to segment phases
  (reach → grasp → transport → release) and measure time, smoothness, compensation.
- Safety copy: only empty, unbreakable objects; seated; caregiver nearby for early sessions.

## M13 — Extra therapy tools
- **Communication board (AAC):** large picture tiles ("haus", "lapar", "sakit", "toilet", "panggil keluarga"…), speaks in
  ID/EN, customisable by family, usable with one tap or voice; works offline.
- **"Use your weak hand" reminders:** daily task list for the affected side, push reminders, simple self-report log.
- **Periodic function tests:** on-screen box-and-block / peg-test style tasks with the hand tracker and a timer;
  weekly schedule; trend in therapist view (label as an app-based proxy, not the clinical test).
- **Phone-as-sensor mode:** phone strapped to the forearm, DeviceMotion/Orientation to count reps and estimate ROM when no
  camera angle works (handle iOS motion permission).
- **EMG game input (optional, hardware):** Web Serial/Web Bluetooth adapter interface; simulator using MUSED-I sEMG data so
  it can be demoed without hardware.
- **Mood & fatigue journal:** emoji scales, shared with caregiver/therapist, feeds the adaptive programme.
- **Swallowing & walking:** education content and therapist-set reminders only; no automated scoring.

## Acceptance
- BM-PERS-1 numbers reproduced inside the app's offline test; calibration → personal model → live scoring → abstain →
  therapist review loop covered by an E2E test.
- ADL cup task works on the fake camera with a recorded clip (record one with the team; label as simulation).
- AAC, reminders, journal, function test: unit + E2E smoke, ID/EN, largest text, dark mode.
Follow `prompts/_REPORT_FORMAT.md`.
