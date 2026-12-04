# BLOCK 06 — Frontend shell: accessibility, i18n, themes, PWA, responsive, camera stage

Goal: the app frame every module lives in, meeting **all** bars in `docs/05_ACCESSIBILITY_SPEC.md`. The UI/UX
teammate will restyle later, so build a clean, calm, functional baseline on design tokens, not a final visual design.

## Build
- **Design tokens** package (colour per theme, typography scale, spacing, radii, elevation, motion, touch sizes) and a
  theme provider: light, dark, high-contrast; follows the system by default; user override persisted.
- **Text scale**: auto + 4+ manual steps (min body 18 px, default 20 px, max ≥ 32 px), applied to the root; persisted
  locally and to the profile. Verify layouts at the largest step and at 200% browser zoom.
- **i18n**: Bahasa Indonesia + English, auto-detected, one-tap switch on every screen, type-safe keys, CI check for
  missing keys, `Intl` formatting, TTS/ASR language follows the UI language.
- **Navigation & layout**: one primary action per screen, persistent Help and Emergency (BE-FAST) access, handedness-aware
  layout (controls toward the unaffected hand), bottom navigation on phones, side navigation on tablets/desktop.
- **PWA**: manifest (maskable icons, standalone), service worker (offline shell + exercise assets + models), background
  sync, non-intrusive update prompt, install prompt guidance for iOS (Add to Home Screen) and Android/desktop.
- **Camera stage component**: permission flow with per-browser recovery instructions; device selection; fullscreen on
  start (with iOS fallback); wake lock; orientation handling; mirrored preview with correct anatomical mapping; overlay
  layer API for modules (skeleton, targets, counters, cues); framing assistant hook; pause/resume on visibility change;
  graceful errors (no camera, in use by another app, permission revoked, unplugged).
- **Audio stage**: mic permission flow, level meter, recording with VAD, TTS service abstraction, voice-command service
  (start/stop/next/repeat/help, ID/EN) with a visible "I heard: …" transcript.
- Onboarding (M0) screens wired to the backend; settings screen (language, text size, theme, voice, handedness, camera).
- `docs/ui/SCREENS.md` screen inventory with all states; Storybook (or equivalent) with every component in every theme
  and text size.

## Acceptance
- axe: 0 serious/critical; Lighthouse accessibility ≥ 95 and PWA installable; Playwright screenshots across the device
  matrix in `05_ACCESSIBILITY_SPEC.md` §6, in light/dark/high-contrast and smallest/largest text.
- Fullscreen camera stage works on Chrome desktop, Android Chrome, and iOS Safari (document manual checks with photos
  or notes from a teammate's device).
Follow `prompts/_REPORT_FORMAT.md`.
