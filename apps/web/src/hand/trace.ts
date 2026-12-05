/**
 * Downsampled landmark trace of one attempt for the therapist's replay (and for labelling repetitions in M11): at most
 * 10 fps and 90 s, coordinates as integers × 1000 (≈ 0.1% of the frame). Derived data, never video.
 * - layout "hand": the exercised hand's 21 points;
 * - layout "arm": 9 pose points (nose, shoulders, elbows, wrists, hips), for upper-limb exercises.
 */
import { pickHand, type Frame, type Side } from "@regain/vision";

export type TraceLayout = "hand" | "arm";
export interface Trace { fps: number; side: Side; layout: TraceLayout; frames: number[][] }
/** Pose landmarks kept in an arm trace (same order as the API's TRACE_POINTS["arm"]). */
export const ARM_TRACE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24] as const;

export class TraceRecorder {
  private frames: number[][] = [];
  private last = -Infinity;
  private t0 = NaN;
  constructor(private side: Side, private layout: TraceLayout = "hand", private fps = 10, private maxFrames = 900) {}
  push(f: Frame): void {
    if (this.frames.length >= this.maxFrames || f.tMs - this.last < 1000 / this.fps - 5) return;
    if (!Number.isFinite(this.t0)) this.t0 = f.tMs;
    this.last = f.tMs;
    const t = Math.max(0, Math.round(f.tMs - this.t0));
    if (this.layout === "hand") {
      const h = pickHand(f, this.side);
      this.frames.push(h ? [t, ...h.flatMap(([x, y]) => [clamp(x), clamp(y)])] : [t]);
      return;
    }
    const pts = ARM_TRACE_IDX.map((i) => f.pose?.[i]);
    const ok = pts.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    this.frames.push(ok ? [t, ...pts.flatMap((p) => [clamp(p!.x), clamp(p!.y)])] : [t]);
  }
  result(): Trace | null {
    return this.frames.some((fr) => fr.length > 1) ? { fps: this.fps, side: this.side, layout: this.layout, frames: this.frames } : null;
  }
}
const clamp = (v: number) => Math.max(-1000, Math.min(2000, Math.round(v * 1000)));
