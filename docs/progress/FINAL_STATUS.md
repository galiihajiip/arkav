# REGAIN: final status (end of Block 17, 2026-12-06)

## What works
- **All PRD modules M0–M13 run end to end** in one stack (`make up`), in Indonesian and English, light, dark and high
  contrast, 18–32 px text, from 360 px phones to desktops, installable and usable offline. The modules are:
  - onboarding;
  - hand, upper limb, face, speech;
  - brain practice;
  - mirror therapy and watch–imagine–do;
  - adaptive coach;
  - progress, family and therapist views;
  - safety and consent;
  - therapist-calibrated personal models;
  - daily activities with real objects;
  - AAC, weak hand, function tests, phone sensor, EMG, journal, swallowing and walking.
- **On-device AI.** Pose, hand, face and object detection (MediaPipe), Whisper speech recognition and acoustic
  analysis all run in the browser. The server receives numbers only, with consent.
- **Safety.**
  - Emergency is one tap from every screen, including the camera stage, and works offline.
  - A symptom check before practice stops the session on red flags.
  - The BE-FAST self-check never reassures.
  - A consent centre covers UU PDP rights.
- **Demo.** `make demo` → `#/demo`: a presenter path of 7 steps in about 3 minutes, with synthetic data and a sample
  camera fallback.

## Evidence (final QA run, 2026-12-06)

| Check | Result |
|---|---|
| `make test` | API **331 passed**, 7 skipped (container run: docs not mounted); vision 138, speech 37, cognition 17, api-client 4, ui-tokens 74 (incl. contrast in all themes), i18n 6 + check **1,811 keys × 2 languages**, web 80: all passed |
| `make lint` | ruff + every TypeScript package: clean |
| `make security` | gitleaks (all commits): no leaks · `pnpm audit --prod`: 0 · dev: 4 moderate (build-time `glob`/`minimatch` via workbox-build, accepted) · pip-audit: 0 · live security headers: OK |
| Bundle budget (in `pnpm build`) | entry 198 KB gzip (budget 215), every lazy chunk ≤ 130 KB: OK |
| `make lighthouse` | 21 screens × mobile and desktop = 42 runs: **accessibility 100, best practices 100 on all** (only flag: source maps not shipped) |
| Golden journeys (Block 16) | 12 tests (6 journeys × ID-light-smallest / EN-dark-largest): **3 runs in a row, 12/12 each** |
| Full `make e2e` (demo-mode stack), first run | 158 passed, 13 failed. Most were one real bug: the DEMO badge in the top bar pushed **Emergency off-screen on phones** → moved to a strip above the content; plus the route sweep missing `/demo`, and WebKit media-control console noise. All affected specs rerun: 69 + 7 passed |
| Full `make e2e`, final run | **168 passed, 2 failed, 21 skipped**. The 2 (camera-stage Emergency test hitting the 30 s default under load; watch–imagine–do, a known load flake) pass when rerun (7/7) |
| `e2e/demo.spec.ts` | presenter path with the sample camera counting reps: passed |

## Known issues (honest list)
- **Real devices not tested yet.** `docs/qa/DEVICE_MATRIX.md` is ready; the team needs to fill at least 4 devices
  (iPhone, Android, Windows laptop, MacBook). FPS on phones is unmeasured.
- **No validation with stroke survivors.**
  - Accuracy comes from public datasets: healthy volunteers, TRSP (9 patients), TORGO, and source-biased face photos.
  - The personal models abstain when unsure, and every result says it is not a diagnosis.
  - A pilot with a partner therapist is the next step.
- **Unvalidated thresholds.** The self-check arm-drift and face triggers are escalation-only and documented. Self-check
  and safety copy need review by a clinician.
- **Exercise-video dataset clips** (exemplars, sample camera for hand/arm) are local-only until the licence is
  confirmed. The avatar clips (CC BY 4.0) are committed.
- **Elbow extension with the seated dataset clip counts only with the 1.5× movement boost.** The auto-calibration
  target needs investigation.
- **Load-sensitive camera E2E tests** (arm, observe, cognition full session) occasionally time out when every
  project runs at once. They are green alone and in the golden-only runs.
- **Not built:** baseline assessment as onboarding step 8; admin page for therapist verification (done via API);
  live LLM evaluation (no credentials; templates work without it).
- **Open ASVS items:** breached-password check; app-level encryption at rest; encrypted backups.

## Where things are
- **Run:**
  - `make up` (normal) / `make demo` (pitch);
  - `make test`, `make lint`, `make e2e`, `make security`, `make lighthouse`;
  - `make backup` / `make restore`.
- **Decisions:** `docs/adr/0001–0021`.
- **Traceability (PRD → block → evidence):** `docs/09_TRACEABILITY.md`.
- **Competition:**
  - `docs/preliminary/`: proposal draft, Lean Canvas and its brief, wireframes, AI implementation, problem facts;
  - `docs/final/`: Hacking Day playbook, pitch outline;
  - `docs/demo/DEMO_SCRIPT.md`.
- **Design hand-off:** `docs/ui/HANDOFF.md`, `docs/ui/tokens.studio.json`, `docs/ui/uiux_brief/`,
  `docs/ui/SCREENS.md`.
- **Security:** `docs/security/`.
