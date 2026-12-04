# Block 07 — Vision engine core

## Outcome
REGAIN now runs a live, on-device exercise engine in the browser: camera → MediaPipe hand/pose landmarks in a Web Worker →
quality gate → One Euro smoothing → calibrated progress → repetition state machine → (optional) personal-model verdict →
spoken ID/EN cues, on a fullscreen camera stage with large controls. The scoring code is the same as the benchmark's
(golden parity tests), and an end-to-end test with a fake camera (dataset video) proves repetitions are counted with zero
page errors. An adaptive delegate keeps it usable on devices with software GPUs (2 → 12 FPS).

## What was built / changed
- `packages/vision`: numpy-compatible numeric helpers, geometry, `clipFeatures` (benchmark port), per-frame `signal`s for both
  framing modes, `checkQuality`, `RepCounter` (hysteresis, dwell, gap abort, partial attempts), `OneEuro`, `PersonalModel`
  (Newton/IRLS logistic regression, median imputation, abstention, JSON round trip), exercise definitions as data
  (open_hand, lift_wrist, extend_elbow, lift_object), `ExerciseRunner`, `calibrateFromSamples`.
- Fixtures: `test/fixtures/clips.json.gz` (16 clips, derived landmarks only) and `sklearn_logreg.json`;
  generator `ml/bench/export_vision_fixtures.py`.
- `apps/web`: `scripts/prepare-assets.mjs` (MediaPipe module WASM + official models, SHA-256 verified), `src/vision/worker.ts`,
  `src/vision/useVision.ts` (permissions with per-error messages, backpressure, wake lock, visibility pause, adaptive
  delegate), `src/screens/Exercise.tsx` (setup → 2-step calibration → live run → summary; `?autocal=1` labelled demo mode;
  `?delegate=`/`?pose=` for testing), `src/screens/overlay.ts`, stage CSS, 31 new ID/EN keys, PWA runtime caching for models.
- Infra: Caddy cache headers for models; web image builds `packages/vision`; `apps/api/requirements.lock` (all Python deps
  pinned) used by Docker and CI.
- E2E: `e2e/global-setup.ts` (fake-webcam y4m from the dataset), `e2e/exercise.spec.ts`, `e2e/perf.spec.ts`
  (`REGAIN_PERF=1`), Playwright projects `camera-chromium` and `camera-chromium-gpu`.
- ADR-0002 updated (pin tasks-vision 1.3.0), ADR-0007 (adaptive delegate); BENCHMARK_REPORT §6–7.

## Verification (actual results)
- `@regain/vision`: 32/32 (17 parity, 15 engine incl. sklearn parity and golden runner test).
- Web 4/4, i18n 45 keys, lint clean, API 5/5.
- Playwright: 25 passed (4 perf tests skipped unless `REGAIN_PERF=1`), including the live camera test
  ("15 FPS, 51 ms/frame, delegate=CPU" in headless after the adaptive switch, reps ≥ 1).
- Perf matrix: see BENCHMARK_REPORT §6.

## Problems found and fixed
- **Production outage risk:** an unpinned rebuild pulled `opentelemetry-api` 1.46.0, which breaks FastAPI 0.165's built-in
  telemetry (every request → HTTP 500). Capped `<1.46` with a comment and introduced `requirements.lock`.
- Imputation mismatch in the personal model (median at training, mean at prediction) → fixed; caught by the sklearn parity test.
- Numerically unstable feature (`wrist_n_peaks`) removed from scoring.
- `pose_det` referenced the nose landmark → shoulder (results unchanged).
- Workbox refused to precache 15 MB WASM → runtime CacheFirst for models; dropped the unused non-module WASM (−15 MB).
- GPU delegate on software rendering at 2 FPS → adaptive fallback with a fresh worker.

## Known issues / skipped
- Real phones (iOS Safari, Android) not measured yet; iOS has no Fullscreen API (CSS pseudo-fullscreen used) and fragile
  camera in home-screen PWAs (Block 01). Team test needed.
- Upper-body framing path (pose) is implemented but only exercised by unit tests; the fake camera covers close-up mode.
- Personal model is implemented but not yet wired to a therapist labelling UI (Block 12B) or persisted (Block 05).
- Rep thresholds are generic defaults; to be tuned with team recordings.

## Next steps
- Team: open https://<LAN IP>/#/latihan on an iPhone and an Android phone and report FPS/delegate from the HUD.
- Blocks 05 (backend core) and 06 (frontend shell) to persist calibrations, sessions and personal models.
