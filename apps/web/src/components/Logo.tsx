/**
 * REGAIN wordmark and monogram as inline SVG (paths traced from the brand artwork, see brand/). Both paint with
 * `currentColor`, and `color` defaults to the theme's `--color-logo` token: the logo's own green on light themes, white on
 * dark and high contrast. Pass `tone` for a surface that is always dark (camera stage) or always the brand green.
 * Decorative by default (the link or heading around it carries the name); pass `label` where it stands alone.
 */
import type { CSSProperties } from "react";
import { LOGO_ASPECT, LOGO_R, LOGO_R_BOX, LOGO_VIEWBOX, LOGO_WORDMARK } from "../brand/logoPaths";

type Tone = "theme" | "white" | "green" | "inherit";
const COLOR: Record<Tone, string | undefined> = { theme: "var(--color-logo)", white: "#ffffff", green: "#366452", inherit: undefined };

export function Logo({ height = 28, tone = "theme", label, className }: { height?: number; tone?: Tone; label?: string; className?: string }) {
  const style: CSSProperties = { height, width: Math.round(height * LOGO_ASPECT), color: COLOR[tone], display: "block", flexShrink: 0 };
  return (
    <svg className={`logo ${className ?? ""}`} viewBox={LOGO_VIEWBOX} style={style} role={label ? "img" : undefined}
      aria-label={label} aria-hidden={label ? undefined : true} focusable="false" data-testid="logo">
      <path fill="currentColor" d={LOGO_WORDMARK} />
    </svg>
  );
}

/** The "R" alone, for tight spaces. */
export function LogoMark({ size = 32, tone = "theme" }: { size?: number; tone?: Tone }) {
  const [x, y, w, h] = LOGO_R_BOX;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} style={{ height: size, width: Math.round((size * w) / h), color: COLOR[tone], display: "block" }} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={LOGO_R} />
    </svg>
  );
}
