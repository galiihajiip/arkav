import { pickHand, type Side } from "./signals";
import type { Frame } from "./types";

export type Framing = "upper_body" | "close_up";
export type QualityIssue = "no_hand" | "no_body" | "out_of_frame" | "low_visibility";
export interface Quality { ok: boolean; issue: QualityIssue | null }

const MARGIN = 0.02;
const inFrame = (x: number, y: number) => x > MARGIN && x < 1 - MARGIN && y > MARGIN && y < 1 - MARGIN;

/**
 * Per-frame quality gate. A frame that fails is not scored and produces a hint instead
 * (i18n keys `quality.<issue>`), e.g. "move back a little" for out_of_frame.
 */
export function checkQuality(f: Frame, framing: Framing, needsHand: boolean, poseIdx: readonly number[], side: Side): Quality {
  if (framing === "upper_body") {
    if (!f.pose) return { ok: false, issue: "no_body" };
    for (const i of poseIdx) {
      const p = f.pose[i];
      if (!p) return { ok: false, issue: "no_body" };
      if (p.visibility < 0.5) return { ok: false, issue: "low_visibility" };
      if (!inFrame(p.x, p.y)) return { ok: false, issue: "out_of_frame" };
    }
  }
  if (needsHand) {
    const h = pickHand(f, side);
    if (!h) return { ok: false, issue: "no_hand" };
    if (!h.every(([x, y]) => inFrame(x, y))) return { ok: false, issue: "out_of_frame" };
  }
  return { ok: true, issue: null };
}
