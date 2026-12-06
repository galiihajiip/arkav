/**
 * REGAIN design tokens: the single source of every colour, size, radius, shadow and motion value.
 *
 * Owned by the UI/UX teammate: change values here, run `pnpm --filter @regain/ui-tokens build`, and every screen
 * follows. Logic never hard-codes visual values. `test/contrast.test.ts` fails the build if a change breaks WCAG 2.2 AA
 * contrast in any theme (text ≥ 4.5:1, UI parts and focus rings ≥ 3:1).
 */

export const THEMES = ["light", "dark", "contrast"] as const;
export type ThemeName = (typeof THEMES)[number];

export interface Palette {
  bg: string;            // page background
  surface: string;       // cards, sheets, inputs
  surface2: string;      // subtle sections, selected rows
  text: string;          // body text
  muted: string;         // secondary text (still ≥ 4.5:1)
  border: string;        // decorative separators (no contrast requirement)
  borderStrong: string;  // input and control outlines (≥ 3:1 vs surface)
  primary: string;       // primary buttons, links, selected state
  onPrimary: string;
  primarySoft: string;   // selected-choice background
  onPrimarySoft: string;
  danger: string;        // emergency button
  onDanger: string;
  ok: string;            // success text/icons
  warning: string;       // warning text/icons
  error: string;         // error text/icons
  focus: string;         // focus ring
  logo: string;          // the REGAIN wordmark on page and cards: the logo's own green on light, white on dark and high contrast
  // Charts (Block 14): Okabe-Ito-based, distinguishable with colour-vision deficiency; each ≥ 3:1 vs surface.
  chart1: string; chart2: string; chart3: string; chart4: string;
}

export const palettes: Record<ThemeName, Palette> = {
  light: {
    bg: "#fbfaf7", surface: "#ffffff", surface2: "#eef3f0", text: "#1d1f1e", muted: "#4a514e",
    border: "#d9dcd8", borderStrong: "#6b7470",
    primary: "#0f5c4d", onPrimary: "#ffffff", primarySoft: "#d6efe7", onPrimarySoft: "#0b3d33",
    danger: "#b3261e", onDanger: "#ffffff", ok: "#1f6f3a", warning: "#8a4b00", error: "#a3241b", focus: "#b35c00", logo: "#366452",
    chart1: "#0072b2", chart2: "#b35900", chart3: "#00795a", chart4: "#8e4585",
  },
  dark: {
    bg: "#121614", surface: "#1c221f", surface2: "#26302b", text: "#eef1ef", muted: "#b9c2bd",
    border: "#36403b", borderStrong: "#8b9690",
    primary: "#6fd1b5", onPrimary: "#08261f", primarySoft: "#1f4a3f", onPrimarySoft: "#d6f5ea",
    danger: "#ff8a80", onDanger: "#3b0906", ok: "#7fd49a", warning: "#ffc46b", error: "#ff8a80", focus: "#ffb35c", logo: "#ffffff",
    chart1: "#56b4e9", chart2: "#e69f00", chart3: "#2bd19c", chart4: "#d68cbc",
  },
  contrast: {
    bg: "#000000", surface: "#000000", surface2: "#1a1a1a", text: "#ffffff", muted: "#ffffff",
    border: "#ffffff", borderStrong: "#ffffff",
    primary: "#ffff00", onPrimary: "#000000", primarySoft: "#333300", onPrimarySoft: "#ffff00",
    danger: "#ff6b6b", onDanger: "#000000", ok: "#00ff66", warning: "#ffd400", error: "#ff8080", focus: "#00ffff", logo: "#ffffff",
    chart1: "#00bfff", chart2: "#ffb000", chart3: "#00ff99", chart4: "#ff77ff",
  },
};

/** Text scale steps (multiplier of the 20 px default body). 0.9 → 18 px minimum, 1.6 → 32 px maximum. */
export const TEXT_SCALES = [0.9, 1, 1.2, 1.4, 1.6] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export const typography = {
  // Atkinson Hyperlegible Next (Braille Institute, SIL OFL 1.1): designed for low-vision readers, distinct I/l/1 and
  // O/0, full Latin Extended (Indonesian is plain Latin). Self-hosted, no network font loading. See ADR-0010.
  fontBody: '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  // rem sizes at text scale 1; multiplied by --text-scale. 1rem follows the browser/OS text size setting.
  size: { small: 1.125, body: 1.25, lead: 1.4, h3: 1.4, h2: 1.6, h1: 2, display: 3.5 },
  lineHeight: { body: 1.55, heading: 1.25 },
  weight: { regular: 400, bold: 700, heavy: 800 },
  measure: "60ch", // max line length
} as const;

export const space = { 1: "0.5rem", 2: "1rem", 3: "1.5rem", 4: "2.5rem", 5: "4rem" } as const;
export const radius = { sm: "10px", md: "16px", lg: "24px", pill: "999px" } as const;
export const elevation = {
  1: "0 1px 2px rgb(0 0 0 / 0.08), 0 1px 3px rgb(0 0 0 / 0.06)",
  2: "0 4px 12px rgb(0 0 0 / 0.12)",
  3: "0 12px 32px rgb(0 0 0 / 0.2)",
} as const;
export const motion = { fast: "120ms", base: "200ms", slow: "320ms", easing: "cubic-bezier(0.2, 0, 0, 1)" } as const;
export const touch = { min: "56px", primary: "64px", gap: "8px" } as const;
export const breakpoints = { tablet: 768, desktop: 1180 } as const;

/** The camera stage is always dark (video background) regardless of theme. */
export const stage = {
  bg: "#000000", text: "#ffffff", scrim: "rgb(0 0 0 / 0.55)", accent: "#6fd1b5", badgeBg: "#ffd54a", badgeText: "#000000",
  skeletonHand: "rgb(0 230 180 / 0.95)", skeletonArm: "rgb(255 200 0 / 0.9)", minTextPx: 24,
  // Emergency button on the stage (Block 15): white on dark red, 6.5:1.
  sosBg: "#b3261e", sosText: "#ffffff",
} as const;
