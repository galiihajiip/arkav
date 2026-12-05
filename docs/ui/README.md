# REGAIN UI: handoff for the UI/UX designer

The app already meets the accessibility bars (`docs/05_ACCESSIBILITY_SPEC.md`) with a calm, functional baseline. Your
job is the look and feel: change it freely, and the tests will tell you if a change breaks a bar.

## Where things live
| What | File | Notes |
|---|---|---|
| Colours per theme, type scale, spacing, radii, shadows, motion, touch sizes | `packages/ui-tokens/src/tokens.ts` | After editing run `pnpm --filter @regain/ui-tokens build` (regenerates `css/tokens.css`) and `pnpm --filter @regain/ui-tokens test` (WCAG contrast in every theme) |
| Font | `packages/ui-tokens/css/fonts.css` + `typography.fontBody` | Atkinson Hyperlegible Next, self-hosted (ADR-0010) |
| Component and layout styles | `apps/web/src/app.css` | Uses only `var(--…)` tokens |
| Presentational components | `apps/web/src/components/ui.tsx` | Button, ChoiceGroup, MultiChoice, Toggle, TextField, Card, Page, Banner, Meter, Stat, Empty, Loading, ConfirmDialog |
| Camera stage (always dark) | `apps/web/src/camera/CameraStage.tsx`, `.stage*` in app.css, `stage` tokens | Nothing smaller than 24 px on video |
| Words (ID/EN) | `packages/i18n/src/id.ts`, `en.ts` | Edit wording freely; keep `{placeholders}`; `pnpm --filter @regain/i18n check` |
| Screens and their states | `docs/ui/SCREENS.md` | Design from this list |

Containers (data, camera, API) are in `apps/web/src/screens/*` and `apps/web/src/app/*`. You should not need to touch
them to restyle.

## See every component
Open **https://localhost/#/galeri**. It shows every component in its states, with theme and text-size switches at the
top. `make screenshots` writes the device matrix to `docs/ui/screenshots/` (360/768/1366 px; light at 18 and 32 px;
the gallery in all three themes).

## Rules any design must keep
- Body text is never under 18 px; the default is 20 px and the largest step is 32 px. Use `var(--fs-*)`, never fixed px for text.
- Touch targets are at least 56 px, and the primary action is at least 64 px tall and full width on phones.
- Contrast is at least 4.5:1 for text and 3:1 for UI parts and focus rings, in light, dark **and** high contrast.
- Never use colour alone: pair it with an icon, text, ✓ or outline.
- One primary action per screen. Emergency (119) and Help are reachable from every screen.
- Big controls follow `<html data-hand="left|right">` (the unaffected hand).
- Check: `make lint`, `make test-web`, `make e2e` (axe in every theme and size, no clipping, layout matrix) and
  `make lighthouse` (accessibility ≥ 95; currently 100 everywhere).
