# UI/UX hand-off (Block 17)

For the teammate who owns the visual design. The app works end to end. Visual values live in one place, so you can
restyle it without touching logic. Start with the brief for designers (`docs/ui/uiux_brief/`, in
Indonesian). It covers the product context, flows, every page and click, and the target pages. This file is the
technical side of the hand-off.

## 1. What you can change freely, and what must stay

| Free to change | Must stay (tests fail otherwise) |
|---|---|
| Colours, typefaces, icons, illustrations, card and button styles, spacing, radii, shadows, motion, layout per breakpoint, brand (logo, name lock-up) | Body text ≥ 18 px at the smallest setting (default 20 px, max 32 px) |
| Order of cards on Home and the patient page (keep "Today's practice" first and alerts first) | Touch targets ≥ 56 px, primary action ≥ 64 px, full width on phones |
| Wording, through the copy files (§5) | WCAG 2.2 AA contrast in light, dark and high contrast: the token test refuses failing colours |
| Illustrations and empty states | Meaning never by colour alone (badges, triage, charts keep icon or text) |
| | Emergency visible on every screen, "Call 119" first on the Emergency page |
| | Consent never pre-ticked; "not a diagnosis" lines; no "you are fine" |
| | Primary action on the strong-hand side; one task per screen in patient flows |

## 2. Tokens (the only place visual values live)
- **Source:** `packages/ui-tokens/src/tokens.ts`. Palettes for light, dark and contrast; typography; space; radius;
  elevation; motion; touch; breakpoints; the camera stage. CSS is generated: `pnpm --filter @regain/ui-tokens build`.
- **For Figma or Tokens Studio:**
  - export file: `docs/ui/tokens.studio.json`, regenerated with `pnpm --filter @regain/ui-tokens export`;
  - import it with the Tokens Studio plugin, which can turn it into Figma variables;
  - the file has three themes (light, dark, contrast) plus a `global` set.
- **Coming back:** send the edited JSON (or a list of token changes). It is applied to `tokens.ts`, then the contrast
  test (`pnpm --filter @regain/ui-tokens test`) checks every text and UI pair in all three themes.
- **New tokens are fine** (e.g. `brand`, `illustrationBg`). Name the role, not the colour.
- **Font:** Atkinson Hyperlegible Next (SIL OFL), self-hosted. A replacement must be open-licensed, legible at large
  sizes and cover Indonesian. Put it in `@fontsource` or `public/`, never on a CDN, because the CSP forbids other
  origins.

## 2b. Logo
The wordmark and icons are in place (`docs/ui/BRAND.md`): which version goes on which surface, clear space, minimum
size. Colours follow the theme through the `logo` token. To change the artwork, replace the files in `brand/source/`,
then `make brand-trace && make brand`.

## 3. Components (where styling is applied)
- **Presentational components:** `apps/web/src/components/ui.tsx`. These are Button, LinkButton, ChoiceGroup,
  MultiChoice, Toggle, TextField, Card, Page, Banner, Meter, Stat, Empty, Loading and ConfirmDialog.
- **Other component files:** charts in `components/charts.tsx`; the camera stage in `camera/CameraStage.tsx`; safety UI
  in `safety/SafetyUi.tsx`.
- **Styles:** `apps/web/src/app.css` (classes only; values come from the token variables).
- **Living gallery** (instead of Storybook): `https://localhost/#/galeri`. It shows every component in the current
  theme and text size. Change both at the top of the page.

## 4. Screens and states
- **Inventory:** `docs/ui/SCREENS.md`. It lists every route, who sees it, the states it handles and its copy-key
  prefix, Blocks 06–17.
- **Screenshots:** `make screenshots` writes the layout matrix to `docs/ui/screenshots/`. That is 8 device sizes
  × 3 themes × 2 text sizes.
- **Live:** `make demo`, then `https://localhost/#/demo` signs you in to sample accounts (patient, family, therapist)
  in one tap.

## 5. Copy (every word on screen)
- `packages/i18n/src/id.ts` (Indonesian, the source) and `en.ts` (English, type-checked against it). There are
  1,800+ keys.
- Keep the `{placeholders}`. A missing key in either language fails the build (`pnpm --filter @regain/i18n check`).
- To propose wording, edit the files or send a table of key, new ID and new EN. The brief CSV
  (`docs/ui/uiux_brief/lampiran/teks_ui_id_en.csv`, a snapshot) has every key.

## 6. Accessibility checks that run on every change
- **axe:** 0 serious or critical issues on every screen × theme × text size (`e2e/a11y.spec.ts`).
- **Layout:** no horizontal scroll and no clipped controls from 360 px to 1920 px, portrait and landscape
  (`e2e/layout.spec.ts`).
- **Tokens:** contrast test on every token pair (`packages/ui-tokens/test`).
- **Full spec:** `docs/05_ACCESSIBILITY_SPEC.md`.

## 7. Suggested order of work
1. Brand and palette in Tokens Studio. Run the contrast test early.
2. Buttons, choices and cards in the gallery, at the largest text size, in high contrast.
3. Camera stage (always dark): instruction line, counter, Stop and Emergency.
4. The demo path screens (`#/demo`): Home, exercise, result, family, therapist, Emergency. These are what the judges
   see first.
5. The rest of the screens in `SCREENS.md`.
