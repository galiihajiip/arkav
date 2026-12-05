import { pickHand, type Side } from "./signals";
import type { Frame } from "./types";

export type Framing = "upper_body" | "close_up";
export type QualityIssue = "no_hand" | "no_body" | "out_of_frame" | "low_visibility" | "lost_person";

/**
 * Person anchor: where the exercising person's shoulders were during calibration. The pose model can latch onto a
 * person-like object (a hanging cloth, a coat, a photo) when the real person is partly out of view; on a seated side-view
 * test video the full model did so in ~6% of frames (lite: 52%). Frames whose "person" jumps away from the anchor are
 * rejected instead of measured.
 */
export class PersonAnchor {
  private mids: [number, number][] = [];
  private widths: number[] = [];
  private anchor: { x: number; y: number; w: number } | null = null;
  add(f: Frame): void {
    const l = f.pose?.[11], r = f.pose?.[12];
    if (!l || !r || l.visibility < 0.5 || r.visibility < 0.5) return;
    this.mids.push([(l.x + r.x) / 2, (l.y + r.y) / 2]);
    this.widths.push(Math.hypot(l.x - r.x, l.y - r.y));
  }
  finish(): boolean {
    if (this.mids.length < 5) return false;
    const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    this.anchor = { x: med(this.mids.map((m) => m[0])), y: med(this.mids.map((m) => m[1])), w: Math.max(0.03, med(this.widths)) };
    return true;
  }
  get ready(): boolean { return this.anchor !== null; }
  /** True when the pose is plausibly the same person (or there is no anchor yet). */
  same(f: Frame): boolean {
    const a = this.anchor, l = f.pose?.[11], r = f.pose?.[12];
    if (!a || !l || !r) return true;
    const mx = (l.x + r.x) / 2, my = (l.y + r.y) / 2;
    // Allow leaning and reaching (the trunk moves), but not a jump across the room. Width uses a generous floor
    // because a side view makes the apparent shoulder width small.
    const reach = Math.max(a.w * 1.2, 0.15);
    return Math.hypot(mx - a.x, my - a.y) <= reach;
  }
}
export interface Quality { ok: boolean; issue: QualityIssue | null }

const MARGIN = 0.02;
const inFrame = (x: number, y: number) => x > MARGIN && x < 1 - MARGIN && y > MARGIN && y < 1 - MARGIN;

/**
 * Per-frame quality gate. A frame that fails is not scored and produces a hint instead
 * (i18n keys `quality.<issue>`), e.g. "move back a little" for out_of_frame.
 */
export function checkQuality(f: Frame, framing: Framing, needsHand: boolean, poseIdx: readonly number[], side: Side, anchor?: PersonAnchor): Quality {
  if (framing === "upper_body") {
    if (!f.pose) return { ok: false, issue: "no_body" };
    if (anchor && !anchor.same(f)) return { ok: false, issue: "lost_person" };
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
