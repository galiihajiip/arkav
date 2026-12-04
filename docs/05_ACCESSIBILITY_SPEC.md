# 05 — Accessibility & platform spec (elderly stroke survivors)

These are **quality bars**, not visual design. The UI/UX teammate owns the look; this spec owns what must
be true regardless of the look. Claude Code: research current guidance (WCAG 2.2, W3C "Older Users and
Web Accessibility", Apple HIG / Material accessibility, aphasia-friendly writing) and improve on this.

## 1. Text & sizing
- Root font size from a **user text-scale setting** with at least 4 steps: 100% = 20 px body,
  minimum step 18 px, maximum ≥ 32 px. Headings scale proportionally. Use `rem`/`clamp()`; never fixed px for text.
- **Auto mode (default):** respect OS/browser text size (`font-size` inheritance and the user's zoom), choose a larger
  default on small, high-DPI phones, and suggest "Bigger text?" if the user zooms or mis-taps repeatedly.
- Layout must survive 200% text without horizontal scrolling or clipped buttons (test it).
- Line height ≥ 1.5, max line length ~60 characters, left-aligned, no all-caps paragraphs, no thin fonts.
  Pick a highly legible, open-licensed font with full Indonesian coverage (e.g. Atkinson Hyperlegible, Inter, Lexend;
  evaluate and decide).

## 2. Interaction
- Touch targets ≥ 56 × 56 px with ≥ 8 px spacing; primary action ≥ 64 px tall, full width on phones.
- **One-handed and left/right-hand aware:** primary controls reachable by the user's *unaffected* hand; mirror
  the layout when the affected side requires it.
- No gestures that need precision or two fingers (no pinch, no long-press-only, no swipe-only).
- No time limits on reading/answering; exercises have pause everywhere; generous debounce for tremor
  (ignore accidental double taps).
- Undo instead of confirmation dialogs where possible; confirmation for destructive actions.
- Voice: TTS reads every instruction (toggle), voice commands for start/stop/next/repeat/help in ID/EN.

## 3. Language (ID ⇄ EN)
- Detect from `navigator.languages` (default **Bahasa Indonesia** for `id*`, English otherwise); one-tap switch
  visible on every screen; persisted per user and synced.
- 100% string coverage enforced by a CI check (missing key fails the build). Plurals, dates, numbers via `Intl`.
- Plain language: short sentences, everyday words ("Angkat tangan kanan pelan-pelan"), no medical jargon in
  patient views; icons + text, never icon-only.
- TTS voice and ASR language follow the UI language.

## 4. Themes
- Light, dark, and high-contrast; default follows `prefers-color-scheme`; respect `prefers-reduced-motion`,
  `prefers-contrast`, and `forced-colors`.
- Contrast ≥ 4.5:1 for text and ≥ 3:1 for UI/graphics in every theme; never colour-only meaning (pair colour
  with icon/text/pattern, since colour-vision deficiency is common in older adults).
- All colours, radii, spacing, typography, motion come from **design tokens** (`packages/ui-tokens`) so the
  UI/UX teammate can retheme without touching logic.

## 5. Camera exercise screens
- Enter **fullscreen** automatically on exercise start (Fullscreen API with a user gesture; iOS Safari fallback:
  edge-to-edge layout, `100dvh`, hidden chrome, standalone PWA display). Lock to the best orientation when supported.
- Video fills the screen (`object-fit: cover`, with a correct landmark overlay mapping). Large translucent
  overlay: rep counter, progress ring, one big Pause button, one cue line. Nothing smaller than 24 px on top of video.
- Framing assistant: silhouette guide, live "move back / more light / turn slightly" hints, auto-start when framed.
- Mirror the preview for the user (natural), but keep anatomical left/right correct in metrics and wording.
- Wake lock during exercises; handle tab hide, incoming call, rotation, camera unplug, and permission revoke
  gracefully with resume.
- Camera selector when multiple cameras exist; remember the choice.

## 6. PWA & responsiveness
- Installable (manifest, icons incl. maskable, splash), service worker with offline exercise mode, background sync,
  update prompt that never interrupts an exercise.
- Breakpoints validated at 360, 390, 768, 820, 1024, 1180, 1366, 1920 px, portrait and landscape.
- Targets: iPhone (Safari), iPad (Safari, split view), Android phone & tablet (Chrome), Windows (Chrome/Edge),
  macOS (Safari/Chrome), Firefox where camera APIs allow. Document any platform limitation found.
- Performance: inference in a worker, adaptive model complexity and resolution by device capability, frame skipping
  under load; target ≥ 15 FPS on mid-range phones.

## 7. Cognitive & emotional load
- One task per screen; progress indicator ("Latihan 2 dari 5"); consistent placement of Back/Help/Emergency.
- Encouraging, never shaming language; celebrate effort, not only accuracy; show "today vs first week".
- Error messages say what happened, why, and what to do, in one or two short sentences, with a button that does it.
- Aphasia-friendly options: pictures with key words, read-aloud, yes/no answers via big buttons or voice.

## 8. Verification
- axe-core in CI (0 serious/critical), Lighthouse a11y ≥ 95, keyboard-only and screen-reader smoke tests
  (VoiceOver iOS/macOS, TalkBack, NVDA), 200% text test, dark/high-contrast screenshot tests,
  Playwright device matrix screenshots.
