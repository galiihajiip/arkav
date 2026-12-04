# BLOCK 16 — End-to-end integration, cross-device QA, hardening, performance

Goal: REGAIN works **perfectly and in one piece**: every module integrated, no errors, fast on ordinary devices.

## Do
- **Fake devices for automation**: convert exercise-dataset clips and team recordings to `.y4m`/`.wav` and drive Chromium
  with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=… --use-file-for-fake-audio-capture=…`.
  Build fixtures per module (good rep, incomplete rep, poor lighting, no person, two people).
- **Golden user journeys** (Playwright, in ID and EN, light and dark, smallest and largest text):
  1. First open → onboarding → permissions → baseline → first hand exercise → summary (< 2 minutes).
  2. Daily plan across hand, upper limb, face, speech, cognition, mirror → synced → caregiver sees it.
  3. Offline session → reconnect → sync without duplicates.
  4. Red-flag → emergency path.
  5. Therapist prescribes → patient plan updates.
  6. Permission denied / camera busy / model download fails → graceful recovery.
- **Device matrix**: Playwright projects for Chromium, WebKit, Firefox with mobile/tablet/desktop viewports; plus a manual
  checklist for real iPhone, iPad, Android phone/tablet, Windows, and macOS that teammates fill in
  (`docs/qa/DEVICE_MATRIX.md`, with notes and screenshots).
- **Performance**: bundle-size budget, code splitting per module, model lazy loading, Lighthouse performance on mid-range
  mobile profile, FPS logging on real phones; fix the top bottlenecks.
- **Resilience**: chaos tests (kill the API mid-session, slow network, storage full); error boundaries everywhere; client
  error telemetry reaches the API logs.
- **Accessibility audit** of the whole app against `docs/05_ACCESSIBILITY_SPEC.md` §8; fix everything serious.
- Remove dead code, TODOs that block release, debug logs; update docs.

## Acceptance
- All golden journeys green in CI three runs in a row (no flakes); device matrix filled for at least 4 real devices.
- Zero console errors in the journeys; zero unhandled API errors in logs during the E2E run.
Follow `prompts/_REPORT_FORMAT.md`.
