/**
 * One Euro filter (Casiez et al., CHI 2012): adaptive low-pass that smooths jitter/tremor at low speed and keeps
 * latency low at high speed. Handles NaN (tracking gaps) by passing them through and resetting after the gap.
 */
export class OneEuro {
  private xPrev = NaN;
  private dxPrev = 0;
  private tPrev = NaN;
  constructor(private minCutoff = 1.0, private beta = 0.02, private dCutoff = 1.0) {}

  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  reset() { this.xPrev = NaN; this.dxPrev = 0; this.tPrev = NaN; }

  filter(x: number, tMs: number): number {
    if (!Number.isFinite(x)) { this.reset(); return NaN; }
    if (!Number.isFinite(this.xPrev) || !Number.isFinite(this.tPrev) || tMs <= this.tPrev) {
      this.xPrev = x; this.tPrev = tMs; this.dxPrev = 0; return x;
    }
    const dt = (tMs - this.tPrev) / 1000;
    const dx = (x - this.xPrev) / dt;
    const edx = this.dxPrev + OneEuro.alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xPrev + OneEuro.alpha(cutoff, dt) * (x - this.xPrev);
    this.xPrev = out; this.dxPrev = edx; this.tPrev = tMs;
    return out;
  }
}
