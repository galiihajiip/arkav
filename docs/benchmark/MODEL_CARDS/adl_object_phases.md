# Model card: ADL object location and phase segmentation (M12)

- **Intended use:** time the parts of an everyday movement with a real object (reach, grasp, carry, goal, put down) to
  follow a person's own change. Practice aid, not an assessment of independence or a clinical ADL score.
- **Components:**
  - MediaPipe Object Detector, EfficientDet-Lite2 int8 (COCO; Apache 2.0), about 3 runs per second on the CPU;
  - MediaPipe Hand and Pose landmarks;
  - a rule-based phase machine (`packages/vision/src/adl.ts`): palm-centre speed in shoulder widths per second, a
    ≤ 350 ms running median and time-based speed smoothing (3–30 fps), a 300 ms settle, a reach that must be towards the object, and a mouth zone of 1.1 shoulder widths.
- **Evidence:**
  - BM-OBJ-1 (BENCHMARK_REPORT §13b): COCO val AP50 cup 0.45 / spoon 0.14 / bowl 0.37 / bottle 0.32. A held bottle was
    found in 22% of real webcam frames; an avatar can or glass in 60%.
  - Phase segmentation (§13c): both moves of the VR-AOT avatar clip, plus synthetic cup and spoon movements.
- **Limitations:**
  - spoons are poorly detected (the bowl is the anchor for the spoon task);
  - no real-person ADL data yet;
  - the speed thresholds come from an avatar and synthetic data; very slow movement (< 0.35 shoulder widths/s) may not
    start a reach;
  - a side camera view is not supported (the mouth must be visible).
- **Safeguards:**
  - safety copy (empty, unbreakable objects; seated; a companion for the first sessions);
  - tap or "my hand is on it" fallback when the object is not found;
  - no score is shown, only "reached the goal" and times.
