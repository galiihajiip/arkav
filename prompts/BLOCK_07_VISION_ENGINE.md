# BLOCK 07 — Vision engine core (shared by hand, upper-limb, face modules)

Goal: one robust, fast, well-tested runtime that turns camera frames into trustworthy exercise feedback, driven by
**data-defined exercises**. Use the winners from Block 03.

## Build
- Inference in a Web Worker (OffscreenCanvas where supported), GPU delegate / WebGPU when available with automatic CPU
  fallback; adaptive input resolution and frame skipping by measured device capability; models lazy-loaded per module and
  cached for offline.
- Pipeline stages, each pure and unit-tested: landmarks → confidence/visibility gate → smoothing (One Euro / Kalman,
  per Block 03) → normalisation (body/hand/face scale, palm frame, inter-ocular distance) → kinematics (angles, distances,
  ROM, velocity, smoothness such as SPARC/LDLJ) → phase/rep state machine (hysteresis + dwell + reset on tracking gaps) →
  scoring vs calibration targets → cue generator (debounced, prioritised, localised, spoken).
- **Calibration flows**: neutral pose, comfortable maximum, healthy-side reference (averaged over several stable takes),
  stored per user and per exercise; recalibration prompts when results drift.
- **Quality gate & honesty**: per-frame and per-rep quality flags (lighting, framing, occlusion, low confidence, speed);
  a rep with poor quality is not scored and the user gets a helpful hint instead.
- **Exercise definition schema** (JSON Schema + TS types) and a generic runner; adding an exercise = adding data.
- **Recording**: store landmark streams (not video) per attempt for replay, therapist review, and regression tests.
- **Replay & test harness**: run the engine on dataset videos in Node/Playwright for golden tests (rep counts, angles)
  that guard against regressions; plus a synthetic-motion simulator for deterministic unit tests and demo mode.
- Performance HUD (dev only): FPS, inference ms, dropped frames, model/delegate in use.

## Acceptance
- Golden tests pass on the exercise videos with the rep-count MAE target from the PRD (or the evidence-based revision).
- ≥ 24 FPS on a mid-range laptop and ≥ 15 FPS on a mid-range phone for one active tracker (document actual numbers).
- No memory growth over a 20-minute session (measure).
Follow `prompts/_REPORT_FORMAT.md`.
