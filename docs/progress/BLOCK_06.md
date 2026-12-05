# Block 06 — Frontend shell

## Outcome
REGAIN now has the app frame every module lives in, connected to the Block 05 backend end to end:
- design tokens and a legible self-hosted font;
- typed Bahasa Indonesia ⇄ English;
- an accessible app shell with Emergency and Help everywhere;
- sign-in and registration;
- the 7-step M0 onboarding, saved to the API;
- Settings, Help, BE-FAST Emergency, and caregiver/therapist views;
- a reusable fullscreen camera stage with recovery for every camera failure;
- an audio stage (mic level, VAD recording, TTS, voice commands);
- a PWA with an offline outbox and Background Sync;
- a component gallery.

The bars in `docs/05_ACCESSIBILITY_SPEC.md` are tested automatically. axe found 0 serious/critical issues on every
screen in 3 themes × 2 text sizes, and Lighthouse accessibility is 100 on all 16 screen/form-factor runs. Real-phone
checks remain for the team.

## What was built / changed
- **`packages/ui-tokens`** (new):
  - `src/tokens.ts`: palettes for light, dark and high contrast; type scale; spacing; radii; elevation; motion;
    touch; stage.
  - `css/tokens.css`: generated from the tokens.
  - `css/fonts.css`: Atkinson Hyperlegible Next.
  - Tests: WCAG contrast for every theme, and a check that the generated CSS is current.
- **`packages/i18n`** (new):
  - 395 keys in `id.ts` (source) and `en.ts` (type-checked against `id.ts`).
  - Uses `Intl` for numbers, dates, relative times and plurals.
  - `detectLang`, `speechLang`, and a check script for placeholder parity and plural pairs.
- **`apps/web`** (rewritten shell; logic and presentation separated):
  - `app/context.tsx`: preferences applied to `<html>` and synced to the profile; auth with an offline cached
    account; consents.
  - `app/router.ts`: hash router that moves focus to the page heading.
  - `app/AppShell.tsx`: top bar, bottom/side navigation by role and hand, and offline, upload and update banners.
  - `components/ui.tsx`: presentational components (tremor-safe buttons, choices, switch, fields, banners, meter,
    dialog…).
  - `components/DeviceCheck.tsx`: camera and microphone check.
  - Screens: `Auth`, `Onboarding` (with invite code and share), `Home` (patient home, progress, member home, patient
    detail, link code), `Settings`, `Help` (with connection check), `Emergency` (BE-FAST, call 119 first, onset time,
    notify family), `Gallery`, `Exercise` (rebuilt on the stage: framing assistant → calibration → reps → done → how
    did it feel), and `exerciseRecord.ts` (session → sync payload).
  - `camera/`: `useCamera` (permission, devices, unplugged/revoked, hide/resume, wake lock), `CameraStage`,
    `fullscreen.ts`, per-browser `recovery.ts`, `framing.ts`.
  - `audio/`: `useMic` (level, VAD, recording), `tts.ts` (service interface), `voice.ts` (ID/EN commands with
    transcript).
  - `offline/`: IndexedDB `db.ts`, `outbox.ts` (shared with the SW), local `history.ts`, `useOutbox`.
  - `pwa/pwa.tsx`: update prompt, install prompt, platform and browser detection.
  - `sw.ts`: custom service worker (injectManifest): precache, model cache, NetworkOnly API, Background Sync.
  - `vision/useVision.ts`: now inference only; the camera moved to `useCamera`.
- **API**:
  - `GET /api/v1/auth/session` (always 200).
  - Preferences gained `text_auto`, `voice_commands` and `controls_side`.
  - OpenAPI snapshot and TS client regenerated.
- **E2E** (`e2e/`):
  - `helpers.ts`.
  - `smoke` (connection, one-tap language on every screen, 32 px persisted, themes, manifest, Chromium
    installability).
  - `a11y` (axe and no clipping on every screen × theme × text size for anonymous, patient and caregiver users; 200%
    zoom; 56 px targets on phones).
  - `layout` (8 device sizes, rotated; navigation never covers content; screenshots).
  - `journey` (register → onboarding → first exercise → server; offline mid-exercise → queued → delivered).
  - `exercise` (guest; fullscreen asserted; camera unplugged mid-exercise → retry).
  - `camera-denied` (denied, busy, no camera, mic denied).
- **Tooling**:
  - `scripts/lighthouse.mjs` (`make lighthouse`) and `make screenshots`.
  - `make test-web` and `make lint` cover the new packages; CI runs them plus Lighthouse.
  - The Caddy Dockerfile copies the new packages.
- **Docs**:
  - ADR-0010.
  - `docs/ui/README.md` (designer handoff), `docs/ui/SCREENS.md` (17 screens with states), `docs/ui/DEVICE_CHECKS.md`
    (real-device checklist).
  - `docs/ui/screenshots/` (36 images) and `docs/ui/lighthouse.json`.
  - CREDITS (font, icons, Workbox…), CLAUDE.md and README.

## Decisions (link ADRs)
[ADR-0010](../adr/0010-frontend-shell.md). Choices made along the way, each driven by a test failure or a rule:
- **App shell: only `<main>` scrolls.** axe `target-size` on phones showed sticky bars covering buttons.
- **Interface labels capped at 18 px on phones.** At 32 px on 360 px wide, the Emergency button was cut off. The
  clipping check now guards this; body text still reaches 32 px.
- **Consent is never pre-ticked** (UU PDP explicit consent). The journey test asserts it starts OFF.
- **Emergency: no automatic speech.** Browsers block speech without a tap, and Lighthouse flags it as deprecated.
  "Call 119" is the first element on the page.
- **Fullscreen is requested inside the tap but not awaited.** Some browsers never settle the promise.
- **Outbox flush loops for items added mid-flush.** A post-exercise pain answer was left queued until the next
  trigger.

## Verification
| Command | Result |
|---|---|
| `make test` | API **239 passed**, 2 skipped (need `docs/`/`packages/`; pass with the repo mounted), coverage 96%; vision 32/32; api-client 4/4; ui-tokens 62/62 (contrast); i18n 6/6; i18n check 395 keys × 2; web 52/52 (sync payload, outbox with fake IndexedDB, voice commands, prefs, router, browser detection) |
| `make lint` | ruff clean; tsc clean for web, service worker, api-client, ui-tokens, i18n |
| `pnpm exec playwright test` | **68 passed, 8 skipped, 0 failed**, three consecutive runs on a clean `make up` rebuild |
| `node scripts/lighthouse.mjs` | Accessibility **100** and best-practices **100** on 8 screens × mobile and desktop (`docs/ui/lighthouse.json`) |

The 8 skipped tests:
- 4 perf runs (opt-in with `REGAIN_PERF=1`);
- 2 "56 px targets on phones" runs outside phone projects;
- 2 rotated desktop sizes.

Live camera in the guest test: 10–15 FPS on CPU with the fake camera, depending on how many tests run in parallel.

Bugs found and fixed by these tests:
- The tremor guard swallowed the first tap within 450 ms of page load.
- The grid column could not shrink, so 32 px text overflowed by 22 px.
- The stage could not go fullscreen while still hidden.
- Some browsers report `NotSupportedError` for camera denial, which is now mapped.
- The outbox missed items added during a flush.
- Each anonymous visit logged a 401 to the console; `/auth/session` fixed this.
- The test harness itself only applied the first theme/size, because hash navigation does not reload. This was fixed
  before trusting the results.

## Known issues / risks / skipped items
- **Docker had no internet during most of this block.** The stack was updated by copying builds into the running
  containers. **Update:** once Docker was back online, a clean `make up` rebuilt everything from the Dockerfiles, and
  `make e2e` passed **68/68 three runs in a row** on the rebuilt stack. That rebuild found and fixed two more issues:
  - a flash of the wrong theme before React applied preferences; preferences are now applied before the first paint;
  - server preferences overwriting newer device choices on every app start; they are now pulled only at sign-in.
- **Real devices not tested.** iPhone and Android fullscreen, wake lock, rotation, real permission prompts,
  installation and voice commands need a teammate's phone: `docs/ui/DEVICE_CHECKS.md`. WebKit was tested only as
  iPhone emulation without a camera.
- **Camera-denied tests simulate the browser error.** Headless browsers cannot show permission prompts; WebKit
  ignores the simulation, so those tests run in Chromium only.
- **Voice commands depend on Web Speech recognition**, which is cloud-based in Chrome (disclosed in Settings) and
  absent in Firefox. On-device ASR is Block 11.
- **Background Sync is Chromium-only.** Safari and Firefox upload when the app is opened or comes back online.
- **No Storybook.** The in-app gallery plus screenshot matrix replace it (ADR-0010). Say so if the designer prefers
  Storybook.
- **Not done yet:**
  - the "Bigger text?" suggestion after repeated zoom or mis-taps (spec §1 auto mode);
  - aphasia picture/yes-no modes;
  - a symptom check *before* sessions (Block 15).

## Next steps & what the team needs to decide
- **When Docker has internet**: `make up && make seed-demo && make e2e && make lighthouse`.
- **A teammate with an iPhone and an Android phone**: run `docs/ui/DEVICE_CHECKS.md` (about 20 minutes) and paste
  the results.
- **Designer**:
  - start from `docs/ui/README.md` and `#/galeri`;
  - restyle through `packages/ui-tokens`;
  - tell us if you want Storybook.
- **Next block**: Block 08 (hand module: more hand exercises on the stage, healthy-hand reference, personal model
  training with therapist labels). Alternatively, Block 15 (safety: pre-session red flags, BE-FAST flow polish) if the
  demo needs safety first.
