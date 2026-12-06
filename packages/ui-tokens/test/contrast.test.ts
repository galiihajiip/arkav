import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCss } from "../src/css.ts";
import { contrast } from "../src/contrast.ts";
import { palettes, THEMES } from "../src/tokens.ts";

// [foreground, background, minimum ratio, what it is]
const PAIRS = [
  ["text", "bg", 4.5, "body text"], ["text", "surface", 4.5, "text on cards"], ["text", "surface2", 4.5, "text on subtle"],
  ["muted", "bg", 4.5, "secondary text"], ["muted", "surface", 4.5, "secondary text on cards"],
  ["primary", "bg", 4.5, "links"], ["primary", "surface", 4.5, "links on cards"],
  ["onPrimary", "primary", 4.5, "primary button label"], ["onPrimarySoft", "primarySoft", 4.5, "selected choice label"],
  ["onDanger", "danger", 4.5, "emergency button label"],
  ["ok", "surface", 4.5, "success text"], ["warning", "surface", 4.5, "warning text"], ["error", "surface", 4.5, "error text"],
  ["error", "bg", 4.5, "error text on page"],
  ["borderStrong", "surface", 3, "input outline"], ["borderStrong", "bg", 3, "control outline on page"],
  ["primary", "surface", 3, "selected outline"], ["danger", "bg", 3, "emergency button edge"],
  ["logo", "bg", 3, "REGAIN wordmark on the page"], ["logo", "surface", 3, "REGAIN wordmark in the top bar and cards"],
  ["focus", "bg", 3, "focus ring"], ["focus", "surface", 3, "focus ring on cards"],
  ["chart1", "surface", 3, "chart series 1"], ["chart2", "surface", 3, "chart series 2"],
  ["chart3", "surface", 3, "chart series 3"], ["chart4", "surface", 3, "chart series 4"],
] as const;

describe.each(THEMES)("%s theme meets WCAG 2.2 AA contrast", (theme) => {
  it.each(PAIRS)("%s on %s ≥ %s (%s)", (fg, bg, min) => {
    const p = palettes[theme];
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe("generated CSS", () => {
  it("is up to date (run `pnpm --filter @regain/ui-tokens build`)", () => {
    expect(readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8")).toBe(renderCss());
  });
  it("never lets body text go below 18 px", () => {
    expect(renderCss()).toContain("--fs-body: max(1.125rem,");
    expect(renderCss()).toContain("--fs-small: max(1.125rem,");
  });
});
