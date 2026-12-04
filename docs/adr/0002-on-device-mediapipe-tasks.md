# ADR-0002: On-device perception with MediaPipe Tasks API

- Status: accepted; version decided in Block 07 (see 'Version decision')
- Date: 2026-12-04
- Deciders: Claude Code (Block 03), team to review

## Context
REGAIN needs real-time hand, pose, and face landmarks on ordinary phones and laptops, offline-capable and private
(video must not leave the device). Block 01 research and Block 02 audit compared options.

## Options considered
1. **MediaPipe Tasks (Hand/Pose/Face Landmarker)** in the browser (`@mediapipe/tasks-vision`) and Python (`mediapipe`) for
   benchmarks. Small models (hand 8.4 MB, pose lite/full/heavy 5.5/9.0/30 MB, face 4.2 MB), proven in 5 healthy reference
   web apps, home validity evidence (Track-UL, JMIR Rehab 2026: shoulder/elbow LoA ≈ ±4–9°).
2. **RTMPose/RTMW via ONNX Runtime Web**: more accurate on whole-body benchmarks (authors' claim), but larger models
   (RTMW3D ≈ 369 MB) and no head-to-head browser evidence. Kept as a challenger for server-side therapist review.
3. **Legacy MediaPipe Solutions (`mp.solutions`)**: removed; `mediapipe==0.10.14` is no longer installable (Block 02).

## Decision
Use MediaPipe **Tasks API only**, on-device, in a Web Worker. Pin one version for the whole project; candidates are
**1.2.3** (previous stable) and **1.3.0** (released 2026-12-03). Default to **1.2.3 for demos** unless Block 03/07 shows
1.3.0 is better on our fixtures; benchmark harness currently runs 1.3.0 in Python.
Models are downloaded from Google's official storage by script with SHA-256 checksums (`ml/models/SHA256SUMS`), never
copied from reference repos.

## Consequences
- Nine reference repos' tracking code must be ported to Tasks before reuse.
- Browser FPS on real phones must still be measured (Block 07/16).

## Version decision (Block 07, 2026-12-05)
Measured in Chromium with a fake camera (dataset video, 15 fps) on Apple M1 Pro, hand landmarker in a Web Worker:

| tasks-vision | GPU (Metal) inference | CPU (WASM) inference |
|---|---|---|
| 1.2.3 | 30 ms | 65 ms |
| 1.3.0 | 31 ms | 54 ms |

**Pinned: `@mediapipe/tasks-vision` 1.3.0 (exact)**, matching the Python benchmark (`mediapipe` 1.3.0). CPU is ~17% faster,
which matters most on low-end phones. Risk: released 2026-12-03; rollback = change one line in `apps/web/package.json`.
