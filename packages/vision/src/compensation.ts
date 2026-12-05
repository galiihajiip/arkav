/**
 * Compensation monitor (M2): trunk lean, shoulder hiking and trunk rotation relative to the person's own resting
 * posture, from a front camera. Twin of ml/bench/comp_monitor.py (parity test on TRSP fixtures).
 *
 * Honest limits (ml/bench/bm_comp_cues.py, TRSP, LOSO, front-camera projection; ADR-0012):
 *   lean      apparent shoulder width growing: AUC 0.95; cue precision 0.56 / recall 0.76 on healthy simulations, but
 *             0.20 / 0.34 on stroke patients.
 *   hiking    a shoulder rising toward the head (shrug): AUC 0.74; precision 0.06 on patients.
 *   rotation  AUC 0.54: a depth movement a front camera cannot see → never shown from the front.
 * Therefore cues are OFF by default and are gentle reminders when a therapist turns them on; the indicators are always
 * recorded per repetition as numbers for the therapist, never as a score.
 */
import type { P2 } from "./geometry";
import { nanMedian } from "./num";
import { POSE, type Frame } from "./types";

export const COMP_KINDS = ["lean", "hiking", "rotation"] as const;
export type CompKind = (typeof COMP_KINDS)[number];
export type CompFlags = Record<CompKind, boolean>;
export type CompDev = Record<CompKind, number>;

export const COMP_DEFAULTS = { k: 3, minAbs: { lean: 0.08, hiking: 0.06, rotation: 0.08 } as CompDev, dwellMs: 400 };

const raw = (l: P2, r: P2, head: P2): [number, number, number] =>
  [Math.hypot(r[0] - l[0], r[1] - l[1]), l[1] - head[1], r[1] - head[1]];

const std = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

export class CompensationMonitor {
  private samples: [number, number, number][] = [];
  private base: { width: number; gapL: number; gapR: number; thr: CompDev } | null = null;
  private since: Record<CompKind, number | null> = { lean: null, hiking: null, rotation: null };

  constructor(
    private opts: { k?: number; minAbs?: CompDev; dwellMs?: number; enabled?: readonly CompKind[] } = {},
  ) {}

  get ready(): boolean { return this.base !== null; }
  /** Resting-posture samples collected so far (the baseline needs at least 5). */
  get baselineCount(): number { return this.samples.length; }
  get thresholds(): CompDev | null { return this.base?.thr ?? null; }

  addBaseline(l: P2, r: P2, head: P2): void {
    if ([...l, ...r, ...head].every(Number.isFinite)) this.samples.push(raw(l, r, head));
  }

  finishBaseline(): boolean {
    if (this.samples.length < 5) return false;
    const w = this.samples.map((s) => s[0]), gl = this.samples.map((s) => s[1]), gr = this.samples.map((s) => s[2]);
    const wm = nanMedian(w), gL = nanMedian(gl), gR = nanMedian(gr);
    const k = this.opts.k ?? COMP_DEFAULTS.k, min = this.opts.minAbs ?? COMP_DEFAULTS.minAbs;
    const dev = {
      lean: w.map((x) => x / wm - 1),
      hiking: this.samples.map((s) => Math.max(gL - s[1], gR - s[2]) / wm),
      rotation: w.map((x) => 1 - x / wm),
    };
    this.base = { width: wm, gapL: gL, gapR: gR, thr: {
      lean: Math.max(min.lean, k * std(dev.lean)), hiking: Math.max(min.hiking, k * std(dev.hiking)), rotation: Math.max(min.rotation, k * std(dev.rotation)),
    } };
    return true;
  }

  deviations(l: P2, r: P2, head: P2): CompDev | null {
    const b = this.base;
    if (!b || ![...l, ...r, ...head].every(Number.isFinite)) return null;
    const [w, gl, gr] = raw(l, r, head);
    return { lean: w / b.width - 1, hiking: Math.max(b.gapL - gl, b.gapR - gr) / b.width, rotation: 1 - w / b.width };
  }

  push(l: P2, r: P2, head: P2, tMs: number): { flags: CompFlags; dev: CompDev | null } {
    const d = this.deviations(l, r, head);
    const enabled = this.opts.enabled ?? ["lean", "hiking"];
    const dwell = this.opts.dwellMs ?? COMP_DEFAULTS.dwellMs;
    const flags = { lean: false, hiking: false, rotation: false };
    for (const k of COMP_KINDS) {
      const over = enabled.includes(k) && d !== null && d[k] > this.base!.thr[k];
      if (over && this.since[k] === null) this.since[k] = tMs;
      if (!over) this.since[k] = null;
      flags[k] = over && tMs - this.since[k]! >= dwell;
    }
    return { flags, dev: d };
  }
}

/** Shoulders and head (ear midpoint, else nose) from a MediaPipe pose frame; NaN when not visible. */
export function torsoPoints(f: Frame, minVis = 0.5): { l: P2; r: P2; head: P2 } {
  const p = (i: number): P2 => {
    const q = f.pose?.[i];
    return q && q.visibility >= minVis ? [q.x, q.y] : [NaN, NaN];
  };
  const el = p(7), er = p(8);
  const head: P2 = Number.isFinite(el[0]) && Number.isFinite(er[0]) ? [(el[0] + er[0]) / 2, (el[1] + er[1]) / 2] : p(0);
  return { l: p(POSE.L_SHOULDER), r: p(POSE.R_SHOULDER), head };
}
