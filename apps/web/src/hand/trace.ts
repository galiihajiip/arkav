/**
 * Downsampled hand-landmark trace of one attempt for the therapist's replay: at most 10 fps and 90 s, coordinates as
 * integers × 1000 (≈ 0.1% of the frame), the hand of the exercised side only. Derived data, never video.
 */
import { pickHand, type Frame, type Side } from "@regain/vision";

export interface Trace { fps: number; side: Side; frames: number[][] }

export class TraceRecorder {
  private frames: number[][] = [];
  private last = -Infinity;
  private t0 = NaN;
  constructor(private side: Side, private fps = 10, private maxFrames = 900) {}
  push(f: Frame): void {
    if (this.frames.length >= this.maxFrames || f.tMs - this.last < 1000 / this.fps - 5) return;
    if (!Number.isFinite(this.t0)) this.t0 = f.tMs;
    this.last = f.tMs;
    const h = pickHand(f, this.side);
    const t = Math.max(0, Math.round(f.tMs - this.t0));
    this.frames.push(h ? [t, ...h.flatMap(([x, y]) => [clamp(x), clamp(y)])] : [t]);
  }
  result(): Trace | null {
    return this.frames.some((fr) => fr.length > 1) ? { fps: this.fps, side: this.side, frames: this.frames } : null;
  }
}
const clamp = (v: number) => Math.max(-1000, Math.min(2000, Math.round(v * 1000)));
