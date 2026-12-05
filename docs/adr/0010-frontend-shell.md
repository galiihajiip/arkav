# ADR-0010: Frontend shell: tokens, i18n, app shell, offline outbox, camera/audio stages

- Status: accepted
- Date: 2026-12-05

## Context
Every REGAIN module lives inside one PWA frame that must meet `docs/05_ACCESSIBILITY_SPEC.md` for elderly stroke
survivors:
- large text from 18 to 32 px and more;
- one-handed use toward the unaffected side;
- Indonesian and English;
- light, dark and high-contrast themes;
- offline exercising;
- a fullscreen camera.

The UI/UX teammate restyles later, so visual values must be separable from logic.

## Decisions and options considered

| Topic | Options | Decision | Evidence |
|---|---|---|---|
| Design tokens | CSS-only variables; Style Dictionary; **TS source → generated CSS** | `packages/ui-tokens`: `src/tokens.ts` is the source and `css/tokens.css` is generated. A test fails if the CSS is stale or if any of 20 foreground/background pairs breaks WCAG 2.2 AA in any theme. | 62 contrast tests |
| Font | Inter; Lexend; system UI; **Atkinson Hyperlegible Next** | Atkinson Hyperlegible Next (Braille Institute, SIL OFL), self-hosted via @fontsource at 400/700/800 with latin and latin-ext. It is designed for low vision, with distinct I/l/1 and O/0. No network fonts. | — |
| Text size | Fixed px; **rem × `--text-scale`** | Steps of 0.9, 1, 1.2, 1.4 and 1.6 give 18–32 px body text, plus **Auto**. Auto follows the browser/OS size through `rem` and adds one notch on small high-density phones. Body text never goes below 18 px (`max(1.125rem, …)`). Interface labels (navigation, top bar) are capped at 18 px on phones so four tabs fit 360 px. | Tests at 18 and 32 px; 200% zoom (640 px wide) |
| Themes | Light/dark only; **light/dark/high-contrast + system** | `data-theme="system"` follows `prefers-color-scheme` and `prefers-contrast: more`. `forced-colors` (Windows) has its own rules. Colour is never the only signal: banners carry icons and selected choices carry a ✓ and an outline. | axe in 3 themes |
| i18n | i18next; FormatJS; **small typed module** | `packages/i18n`. `id.ts` is the source and `en.ts` is typed against it, so a missing or extra key is a compile error. A check script verifies placeholder parity and plural pairs. Plurals use `Intl.PluralRules`; dates, numbers, lists and relative times use `Intl`. TTS and ASR languages follow the UI language. There is no runtime dependency, and the same module works in the service worker. | 395 keys; `pnpm --filter @regain/i18n check` |
| Routing | react-router; **hash router (60 lines)** | Hash routes work from any static host and offline, with no server rewrites. Focus moves to the new page's `<h1>` on navigation (for screen readers; no visible ring). | Unit tests |
| App shell | Sticky header/footer over a scrolling page; **fixed shell with a scrolling main area** | Only `<main>` scrolls, so the top bar and navigation never cover content. axe `target-size` flagged covered controls on phones with the first approach. Phones get bottom navigation; tablets and desktops get side navigation on the strong-hand side. | Layout matrix (8 device sizes, rotated) |
| Handedness | None; **`data-hand` from the profile** | Big controls and navigation go toward the *unaffected* hand. Auto derives this from `affected_side`, and it can be overridden in Settings. | — |
| Interaction safety | — | Buttons ignore a second activation within 450 ms (tremor and accidental double taps). Destructive actions use a native `<dialog>` confirmation; elsewhere actions are reversible. Consent switches are **never pre-ticked** (UU PDP explicit consent). | Journey E2E |
| Service worker | generateSW; **injectManifest** | A custom `src/sw.ts` uses Workbox to precache the shell. MediaPipe and the models are cached on first use with CacheFirst. The API is network-only. Background Sync delivers the outbox when the app is closed (Chromium). The update prompt waits for the user and never appears during an exercise. | Installability check (CDP), offline E2E |
| Offline sync client | Workbox background-sync queue; **own IndexedDB outbox** | `src/offline/outbox.ts` is shared by page and SW. The page flushes on start, when back online, when visible, and when an item is added. Retryable failures (offline, 401/403, 408, 429, 5xx) keep the item in order. Other 4xx are set aside so they never block the queue. Calls made during a flush schedule one more pass. | 4 unit tests, offline E2E |
| Camera stage | Per-module code; **one `CameraStage` + `useCamera`** | Handles permission, remembered device choice, and the errors denied, no camera, busy, ended (unplugged or revoked), insecure and unsupported. Each error has per-browser recovery steps (iOS, Android, Samsung Internet, Chrome, Edge, Safari macOS, Firefox). It pauses on hide, resumes or restarts on show, and holds a wake lock. Fullscreen is requested from the tap but not awaited. iPhone has no element fullscreen, so the stage is edge-to-edge (`100dvh`). | Fullscreen asserted in Chromium E2E; simulated media errors E2E |
| Framing assistant | Fixed timer; **quality-gated auto-start** | Calibration starts once the person has been well framed for 1.5 s, with one calm hint held at least 1.2 s. "I am ready" is the manual fallback. | Guest and journey E2E |
| Audio stage | — | `useMic`: level meter, VAD with adaptive noise floor and hangover, and record or auto-stop. `tts.ts`: TtsService interface over Web Speech, slower rate, voice matched to UI language. `voice.ts`: Web Speech recognition with an ID/EN command table; safety commands (help, stop) win; the transcript is always shown ("Saya dengar: …"). | 9 command unit tests |
| Storybook | Storybook 9; Ladle; **in-app gallery** | `#/galeri` shows every presentational component in the live theme and text size. Playwright screenshots it in every theme and size (`docs/ui/screenshots`). This avoids a second build toolchain (and Docker-time network), and the gallery is itself a11y-tested. | axe and screenshots |

## Consequences
- The UI/UX teammate changes `packages/ui-tokens/src/tokens.ts` and `apps/web/src/app.css`. Presentational
  components are in `apps/web/src/components/ui.tsx`. See `docs/ui/README.md`.
- Background Sync works only in Chromium. Safari and Firefox rely on page-level flushing, which runs at start, when
  back online, and when the app is opened again.
- Voice commands need the Web Speech recognition API. It is unavailable in Firefox, and Chrome sends the audio to a
  cloud service. This is disclosed in Settings. An on-device ASR is a Block 11 follow-up.
- Real-device verification (iPhone Safari, Android Chrome) is a manual checklist in `docs/ui/DEVICE_CHECKS.md`.
