/**
 * BE-FAST self-check (Block 15): the face and arm items. Escalation triggers only. A finding below a trigger never means
 * "no stroke", and the app never says so: the self-check can only say "call 119 now" or "this check cannot rule a
 * stroke out; if anything is sudden or you are unsure, call 119" (docs/08_SAFETY_PRIVACY_ETHICS.md, ADR-0019).
 *
 * Face: one smile capture. With a personal baseline (earlier face checks, Block 10) the person's own change decides;
 * without one, an absolute trigger taken from the NON-stroke distribution of BM-BEFAST-FACE (frontal photos, either
 * mouth-corner asymmetry or the frown blendshape above its non-stroke 95th percentile: 9.9 % false alarms, 79 % of stroke
 * photos above; source-biased data, see docs/benchmark/BENCHMARK_REPORT.md §14).
 *
 * Arm: both arms raised forward for 10 s (the NIHSS/BE-FAST arm-drift test). Wrist height relative to the shoulders,
 * in shoulder widths, at the start and the end of the hold. Unvalidated geometric heuristic (no labelled data): the
 * trigger is a clearly visible difference (≥ 0.25 shoulder widths ≈ 9–10 cm), far above landmark jitter (≈ 0.02).
 */
import { compareToBaseline, type Capture, type FaceBaseline } from "./face";
import { POSE, type Frame } from "./types";

/** BM-BEFAST-FACE, rule "either feature > non-stroke p95" (docs/benchmark/results/bm_befast_face/summary.json). */
export const BEFAST_FACE = { mouthV: 0.0934, bsFrown: 0.0153 } as const;

export type ItemResult = "concerning" | "not_seen" | "not_measured";

export interface FaceItem { result: ItemResult; basis: "baseline" | "absolute" | null; value: { mouth_v?: number; bs_frown?: number } }

/** Judge one smile capture. `baseline` = earlier smile captures of this person (from the face check), if any. */
export function judgeFaceSmile(smile: Capture | null, baseline: FaceBaseline | null = null): FaceItem {
  if (!smile || smile.mouth_v === undefined || !Number.isFinite(smile.mouth_v)) return { result: "not_measured", basis: null, value: {} };
  const value = { mouth_v: smile.mouth_v, bs_frown: smile.bs_frown };
  if (baseline?.smile?.length) {
    const c = compareToBaseline({ smile }, { smile: baseline.smile });
    // A single expression cannot reach "much different" (it needs two); "different" (z ≥ 3) is the trigger here.
    const concerning = c.level === "different" || c.level === "much_different";
    // An absolute droop above the trigger still counts, even if the baseline was already asymmetric and noisy.
    const absolute = smile.mouth_v > BEFAST_FACE.mouthV * 1.5;
    return { result: concerning || absolute ? "concerning" : "not_seen", basis: "baseline", value };
  }
  const over = smile.mouth_v > BEFAST_FACE.mouthV || (smile.bs_frown !== undefined && smile.bs_frown > BEFAST_FACE.bsFrown);
  return { result: over ? "concerning" : "not_seen", basis: "absolute", value };
}

export const ARM_DRIFT = {
  holdMs: 10_000,
  /** Both wrists at most this far below the shoulder line (shoulder widths) count as "raised". */
  raisedMax: 0.6,
  /** The arms must be raised this long before the hold clock starts. */
  settleMs: 800,
  /** Give up waiting for both arms after this long; one arm up and the other never = lateralised weakness. */
  raiseTimeoutMs: 12_000,
  windowMs: 1_000,
  driftDiff: 0.25,
  driftOne: 0.35,
  minVisibility: 0.5,
} as const;

export interface ArmState {
  phase: "waiting" | "settling" | "holding" | "done";
  /** Seconds left in the hold (holding). */
  leftS: number;
  /** Which arms are currently raised (anatomical sides). */
  up: { left: boolean; right: boolean } | null;
}
export interface ArmResult {
  result: ItemResult;
  /** Downward drift during the hold, shoulder widths (positive = down). */
  drop: { left: number; right: number } | null;
  /** The side that drifted or could not be raised. */
  side: "left" | "right" | null;
  reason: "drift" | "not_raised" | null;
}

type Sample = { t: number; l: number; r: number };

/** Arm-drift tracker: push every frame; read `state()` for the UI, `result()` when done (or on timeout/stop). */
export class ArmDriftTracker {
  private t0 = NaN;
  private settleFrom = NaN;
  private holdFrom = NaN;
  private samples: Sample[] = [];
  private sawUp = { left: false, right: false };
  private st: ArmState = { phase: "waiting", leftS: ARM_DRIFT.holdMs / 1000, up: null };
  private res: ArmResult | null = null;

  /** Wrist height below the shoulder line for each side, in shoulder widths (null when not visible). */
  static heights(f: Frame): { left: number; right: number } | null {
    const p = f.pose;
    const ls = p?.[POSE.L_SHOULDER], rs = p?.[POSE.R_SHOULDER], lw = p?.[POSE.L_WRIST], rw = p?.[POSE.R_WRIST];
    if (!ls || !rs || !lw || !rw) return null;
    const v = ARM_DRIFT.minVisibility;
    if (ls.visibility < v || rs.visibility < v || lw.visibility < v || rw.visibility < v) return null;
    const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    if (!(sw > 0.02)) return null;
    const line = (ls.y + rs.y) / 2;
    return { left: (lw.y - line) / sw, right: (rw.y - line) / sw };
  }

  push(f: Frame): ArmState {
    if (this.res) return this.st;
    if (!Number.isFinite(this.t0)) this.t0 = f.tMs;
    const h = ArmDriftTracker.heights(f);
    const up = h ? { left: h.left <= ARM_DRIFT.raisedMax, right: h.right <= ARM_DRIFT.raisedMax } : null;
    if (up) { this.sawUp.left ||= up.left; this.sawUp.right ||= up.right; }
    if (this.st.phase === "waiting" || this.st.phase === "settling") {
      if (up?.left && up.right) {
        if (!Number.isFinite(this.settleFrom)) this.settleFrom = f.tMs;
        if (f.tMs - this.settleFrom >= ARM_DRIFT.settleMs) { this.holdFrom = f.tMs; this.st = { phase: "holding", leftS: ARM_DRIFT.holdMs / 1000, up }; }
        else this.st = { phase: "settling", leftS: ARM_DRIFT.holdMs / 1000, up };
      } else {
        this.settleFrom = NaN;
        this.st = { phase: "waiting", leftS: ARM_DRIFT.holdMs / 1000, up };
        if (f.tMs - this.t0 >= ARM_DRIFT.raiseTimeoutMs) this.finishWaiting();
      }
      return this.st;
    }
    // Holding: the arms may drift down (that is what is measured); only the clock decides when it ends.
    if (h) this.samples.push({ t: f.tMs - this.holdFrom, l: h.left, r: h.right });
    const left = ARM_DRIFT.holdMs - (f.tMs - this.holdFrom);
    this.st = { phase: left <= 0 ? "done" : "holding", leftS: Math.max(0, Math.ceil(left / 1000)), up };
    if (left <= 0) this.res = this.judge();
    return this.st;
  }

  state(): ArmState { return this.st; }
  /** The result; before the hold finishes this ends the test early (stop / timeout). */
  result(): ArmResult {
    if (this.res) return this.res;
    if (this.st.phase === "holding") return (this.res = this.judge());
    this.finishWaiting();
    return this.res!;
  }

  private finishWaiting() {
    // One arm went up and the other never did: that is the finding BE-FAST looks for. Neither seen: not measured.
    const one = this.sawUp.left !== this.sawUp.right;
    this.res = one
      ? { result: "concerning", drop: null, side: this.sawUp.left ? "right" : "left", reason: "not_raised" }
      : { result: "not_measured", drop: null, side: null, reason: null };
    this.st = { ...this.st, phase: "done" };
  }

  private judge(): ArmResult {
    const s = this.samples;
    const first = s.filter((x) => x.t <= ARM_DRIFT.windowMs);
    const lastT = s.length ? s[s.length - 1]!.t : 0;
    const last = s.filter((x) => x.t >= lastT - ARM_DRIFT.windowMs);
    // Too little of the hold was seen (person left the frame): cannot judge.
    if (first.length < 3 || last.length < 3 || lastT < ARM_DRIFT.holdMs * 0.6) return { result: "not_measured", drop: null, side: null, reason: null };
    const med = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]!; };
    const drop = {
      left: med(last.map((x) => x.l)) - med(first.map((x) => x.l)),
      right: med(last.map((x) => x.r)) - med(first.map((x) => x.r)),
    };
    const diff = drop.left - drop.right;
    const worse: "left" | "right" = diff > 0 ? "left" : "right";
    const concerning = Math.abs(diff) >= ARM_DRIFT.driftDiff || Math.max(drop.left, drop.right) >= ARM_DRIFT.driftOne;
    return { result: concerning ? "concerning" : "not_seen", drop, side: concerning ? (Math.abs(diff) >= ARM_DRIFT.driftDiff ? worse : drop.left >= drop.right ? "left" : "right") : null, reason: concerning ? "drift" : null };
  }
}

/** The person's (or a companion's) answer about a finding, when automation is unavailable or a known old weakness exists. */
export type HumanAnswer = "yes" | "no" | "unsure";

/**
 * Combine an automated result with what the person knows. Rules (escalation-first):
 * - "concerning" without a known earlier weakness of that kind → concerning.
 * - "concerning" with a known earlier weakness → ask "worse than usual?": yes/unsure → concerning, no → not seen.
 * - "not measured" → ask "do you see it now?": yes/unsure → concerning, no → not seen (still not reassurance).
 */
export function combineItem(auto: ItemResult, knownBefore: boolean, answer: HumanAnswer | null): ItemResult | "ask" {
  if (auto === "concerning" && !knownBefore) return "concerning";
  if (auto === "not_seen" && answer === null) return "not_seen";
  if (answer === null) return "ask";
  return answer === "no" ? "not_seen" : "concerning";
}

export const BEFAST_LETTERS = ["B", "E", "F", "A", "S"] as const;
export type BefastLetter = (typeof BEFAST_LETTERS)[number];
