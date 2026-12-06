// Export the design tokens for the designer (Block 17 hand-off): Tokens Studio JSON (also importable as Figma
// variables through the Tokens Studio plugin), one token set per theme plus a "global" set. Source of truth stays
// src/tokens.ts: a designer's change comes back as a JSON diff and is applied there (docs/ui/HANDOFF.md).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { breakpoints, elevation, motion, palettes, radius, space, stage, TEXT_SCALES, THEMES, touch, typography } from "../src/tokens.ts";

type Tok = { value: string | number; type: string; description?: string };
const tok = (value: string | number, type: string, description?: string): Tok => (description ? { value, type, description } : { value, type });
const ROOT = join(import.meta.dirname, "..", "..", "..");

const sets: Record<string, unknown> = {};
for (const th of THEMES) {
  sets[th] = { color: Object.fromEntries(Object.entries(palettes[th]).map(([k, v]) => [k, tok(v, "color")])) };
}
const rem = (r: number) => `${r * 16}px`;
sets.global = {
  fontFamily: { body: tok(typography.fontBody, "fontFamilies") },
  fontSize: Object.fromEntries(Object.entries(typography.size).map(([k, v]) => [k, tok(rem(v), "fontSizes", `${v}rem at text scale 1 (×${TEXT_SCALES.join(", ×")})`)])),
  fontWeight: Object.fromEntries(Object.entries(typography.weight).map(([k, v]) => [k, tok(v, "fontWeights")])),
  lineHeight: Object.fromEntries(Object.entries(typography.lineHeight).map(([k, v]) => [k, tok(v, "lineHeights")])),
  spacing: Object.fromEntries(Object.entries(space).map(([k, v]) => [k, tok(v, "spacing")])),
  borderRadius: Object.fromEntries(Object.entries(radius).map(([k, v]) => [k, tok(v, "borderRadius")])),
  boxShadow: Object.fromEntries(Object.entries(elevation).map(([k, v]) => [k, tok(v, "boxShadow")])),
  motion: Object.fromEntries(Object.entries(motion).map(([k, v]) => [k, tok(v, "other")])),
  touch: Object.fromEntries(Object.entries(touch).map(([k, v]) => [k, tok(v, "sizing", "minimum touch target; do not go below")])),
  breakpoint: Object.fromEntries(Object.entries(breakpoints).map(([k, v]) => [k, tok(`${v}px`, "sizing")])),
  stage: Object.fromEntries(Object.entries(stage).map(([k, v]) => [k, tok(typeof v === "number" ? `${v}px` : v, typeof v === "number" ? "sizing" : "color", "camera stage (always dark)")])),
};
sets.$themes = THEMES.map((th) => ({ id: th, name: th, selectedTokenSets: { global: "source", [th]: "enabled" } }));
sets.$metadata = { tokenSetOrder: ["global", ...THEMES] };

const out = join(ROOT, "docs", "ui", "tokens.studio.json");
writeFileSync(out, JSON.stringify(sets, null, 2) + "\n");
console.log(`wrote ${out}`);
