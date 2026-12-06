# REGAIN brand assets

The logo is a hand-drawn rounded wordmark, "REGAIN". Sources: `brand/source/` (green on cream, green on white, white on
black). Everything else is generated from them: `make brand` (and `make brand-trace` only if the artwork changes).

## Which version goes where (colour follows the page)

| Surface | Version | How |
|---|---|---|
| App top bar, Welcome / Login / Register hero (light theme) | green `#366452` | `<Logo />` paints with `--color-logo` |
| Same, dark theme and high contrast | white `#ffffff` | same token (`logo` in each palette; contrast-tested ≥ 3:1) |
| Camera stage (always dark) | white | `<Logo tone="white" />` |
| Favicon, app icon, home-screen icon | cream "R" on a green rounded square | `public/icons/icon.svg`, `icon-192/512.png`, `favicon.ico`, `apple-touch-icon.png` |
| Android adaptive (maskable) icon | same, full bleed, R inside the 80 % safe zone | `icon-maskable.svg`, `icon-512-maskable.png` |
| Notification badge (Android status bar) | white "R", transparent | `icons/badge-96.png` |
| Social card / link preview, pitch deck cover | green on cream (light), white on black (dark) | `public/brand/og-image.png`, `og-image-dark.png` |
| PDF report, Word / print documents | green on white, transparent PNG | `apps/api/app/assets/regain-wordmark.png` |
| Loading splash before the app starts | green on cream, white on dark (follows the OS) | inline in `index.html` |

Files for other tools (slides, Figma): `public/brand/regain-wordmark-green.svg`, `-white.svg`, `-green-on-cream.svg`,
`-white-on-black.svg`.

## Rules
- Clear space around the wordmark: at least the height of the "I" (about a quarter of its height) on every side.
- Minimum height: 20 px on screen, 8 mm in print. Below that use the "R" monogram (`<LogoMark />`, `icon.svg`).
- Never stretch, outline, add shadows, or put the green on a coloured background; use the white version there.
- The tagline "Regain what matters." sits under the wordmark in the same colour, never inside it.
- Colours: logo green `#366452`; app background cream `#fbfaf7`. The logo green is only the logo's colour: the interface's
  action colour stays the `primary` token (text and buttons need their own AA contrast).
