/**
 * Healthy-hand reference: the unaffected hand shows what "fully open" looks like for this person, and the affected
 * hand is compared to it finger by finger. Averaging several takes follows rehab-glove-trainer (3-take reference);
 * per-finger guidance from the healthy hand follows neuros-rehab (owner permission; CREDITS.md).
 */
import { fingerExtension, type Five } from "./hand";
import type { P2 } from "./geometry";

export interface HandReference { extension: Five; takes: number }

/**
 * Collects frames of a "fully open" healthy hand. Each take keeps the per-finger 90th percentile (robust maximum);
 * the reference is the mean over takes.
 */
export class ReferenceRecorder {
  private takes: Five[] = [];
  private current: number[][] = [[], [], [], [], []];

  push(hand: readonly P2[] | null): void {
    if (!hand) return;
    fingerExtension(hand).forEach((v, i) => { if (Number.isFinite(v)) this.current[i]!.push(v); });
  }
  /** Close the current take; returns false if it had too few tracked frames. */
  endTake(minFrames = 8): boolean {
    const n = Math.min(...this.current.map((c) => c.length));
    if (n < minFrames) { this.current = [[], [], [], [], []]; return false; }
    this.takes.push(this.current.map((c) => { const s = [...c].sort((a, b) => a - b); return s[Math.floor(0.9 * (s.length - 1))]!; }) as Five);
    this.current = [[], [], [], [], []];
    return true;
  }
  get count(): number { return this.takes.length; }
  result(): HandReference | null {
    if (!this.takes.length) return null;
    const ext = [0, 1, 2, 3, 4].map((i) => this.takes.reduce((s, t) => s + t[i]!, 0) / this.takes.length) as Five;
    return { extension: ext, takes: this.takes.length };
  }
}

/** Per-finger match (0–1) of the affected hand's opening against the healthy reference. NaN where unmeasured. */
export function fingerMatch(affected: Five, ref: HandReference): Five {
  return affected.map((v, i) => {
    const r = ref.extension[i]!;
    if (!Number.isFinite(v) || !Number.isFinite(r) || r < 0.05) return NaN;
    return Math.max(0, Math.min(1, v / r));
  }) as Five;
}

/** Overall match: mean over measurable fingers. */
export function overallMatch(m: Five): number {
  const ok = m.filter(Number.isFinite);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : NaN;
}
