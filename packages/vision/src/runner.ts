/**
 * Generic live exercise runner: frame → quality gate → signal → One Euro smoothing → calibrated progress → repetition
 * state machine → (optional) personal-model verdict on each completed repetition → cue.
 */
import { clipFeatures, FEATURE_NAMES } from "./clipFeatures";
import { COMP_KINDS, torsoPoints, type CompensationMonitor, type CompKind } from "./compensation";
import { nearestTouch } from "./hand";
import { repMetrics, type RepMetrics, type Sample } from "./metrics";
import type { ExerciseDefinition, Localised } from "./exercises";
import { OneEuro } from "./filters";
import type { RepJudge, Verdict } from "./personal";
import { checkQuality, type Framing, type PersonAnchor, type Quality } from "./quality";
import { RepCounter, type RepEvent } from "./reps";
import { pickHand, signal, type Side } from "./signals";
import type { Frame } from "./types";

export interface Calibration { rest: number; target: number }

export interface RunnerState {
  tMs: number;
  quality: Quality;
  raw: number;
  progress: number; // 0..1+ (NaN when not measurable)
  phase: string;
  reps: number;
  partials: number;
  event: RepEvent | null;
  verdict: Verdict | null;
  cue: Localised | null;
  /** Movement metrics of the repetition or partial attempt that just ended (with `event`). */
  metrics: RepMetrics | null;
  /** Thumb opposition: which fingertip (1 index … 4 pinky) the thumb reached at the peak of this repetition. */
  touched: 1 | 2 | 3 | 4 | null;
  /** Largest compensation indicators during the repetition that just ended (shoulder widths), for the therapist. */
  comp: Record<CompKind, number> | null;
  /** A gentle posture reminder to show now (only when cues are enabled), with a long cooldown. */
  compCue: CompKind | null;
  /** Progress before motion amplification (amplification only changes what is shown and counted, never metrics). */
  progressRaw: number;
  /** Kinematic features (FEATURE_NAMES) of the repetition or partial attempt that just ended: M11 training data. */
  clip: Record<string, number> | null;
}

export interface RunnerOptions {
  side: Side;
  framing: Framing;
  calibration: Calibration;
  /** Personal model (M11): judges each completed repetition from its kinematic features, or abstains. */
  personalModel?: RepJudge;
  cueCooldownMs?: number;
  /** Posture monitor with a finished resting baseline (upper-limb exercises). */
  compensation?: CompensationMonitor;
  /** Show posture reminders (off by default: limited precision on stroke patients, ADR-0012). */
  compensationCues?: boolean;
  /** Motion amplification ≥ 1 for very weak movement: a training aid that makes partial movement count and show. */
  amplify?: number;
  /** Where the person was during calibration: frames where the pose jumps elsewhere are rejected (lost_person). */
  anchor?: PersonAnchor;
}

export class ExerciseRunner {
  private filt = new OneEuro(1.2, 0.03);
  private reps: RepCounter;
  private repFrames: Frame[] = [];
  private repSamples: Sample[] = [];
  private peak = { p: -Infinity, touched: null as 1 | 2 | 3 | 4 | null };
  private compMax: Record<CompKind, number> = { lean: -Infinity, hiking: -Infinity, rotation: -Infinity };
  private lastCompCueAt = -Infinity;
  private lastCueAt = -Infinity;
  constructor(private def: ExerciseDefinition, private opt: RunnerOptions) {
    if (!def.signals[opt.framing]) throw new Error(`${def.id} does not support ${opt.framing} framing`);
    this.reps = new RepCounter(def.rep);
  }

  /** Convert a raw signal value into calibrated progress (0 at rest, 1 at the therapist/user target). */
  progressOf(raw: number): number {
    const { rest, target } = this.opt.calibration;
    const span = target - rest;
    return Math.abs(span) < 1e-9 ? NaN : (raw - rest) / span;
  }

  push(f: Frame): RunnerState {
    const q = checkQuality(f, this.opt.framing, this.def.needsHand, this.def.poseLandmarks[this.opt.side], this.opt.side, this.opt.anchor);
    const raw = q.ok ? signal(this.def.signals[this.opt.framing]!, f, this.opt.side) : NaN;
    const smooth = this.filt.filter(raw, f.tMs);
    const progressRaw = this.progressOf(smooth);
    const amp = Math.max(1, this.opt.amplify ?? 1);
    const progress = progressRaw * amp;
    let compCue: CompKind | null = null;
    if (this.opt.compensation?.ready && q.ok) {
      const tp = torsoPoints(f);
      const c = this.opt.compensation.push(tp.l, tp.r, tp.head, f.tMs);
      if (c.dev && this.reps.phase !== "rest") for (const k of COMP_KINDS) this.compMax[k] = Math.max(this.compMax[k], c.dev[k]);
      if (this.opt.compensationCues && this.reps.phase !== "rest" && f.tMs - this.lastCompCueAt > 8000) {
        compCue = COMP_KINDS.find((k) => c.flags[k]) ?? null;
        if (compCue) this.lastCompCueAt = f.tMs;
      }
    }
    if (this.reps.phase !== "rest" || (Number.isFinite(progress) && progress >= this.def.rep.start)) {
      this.repFrames.push(f);
      this.repSamples.push({ t: f.tMs, raw: this.progressOf(raw), smooth: progressRaw, value: smooth });
      if (Number.isFinite(progress) && progress > this.peak.p) {
        this.peak = { p: progress, touched: this.def.signals[this.opt.framing] === "thumb_touch" ? nearestTouch(pickHand(f, this.opt.side)).finger : null };
      }
    }
    const event = this.reps.push(progress, f.tMs);
    let metrics: RepMetrics | null = null;
    let touched: 1 | 2 | 3 | 4 | null = null;
    let comp: Record<CompKind, number> | null = null;
    if (event && event.type !== "aborted") {
      metrics = repMetrics(this.repSamples, this.def.rep.enter / amp);
      touched = this.peak.touched;
      if (this.opt.compensation?.ready && Number.isFinite(this.compMax.lean)) comp = { ...this.compMax };
    }
    let verdict: Verdict | null = null;
    let cue: Localised | null = null;
    let clip: Record<string, number> | null = null;
    if (event && event.type !== "aborted" && this.repFrames.length >= 3) {
      const feats = clipFeatures(this.repFrames);
      clip = Object.fromEntries(FEATURE_NAMES.map((k) => [k, feats[k]]));
    }
    if (event?.type === "rep") {
      if (this.opt.personalModel && clip) verdict = this.opt.personalModel.verdict(FEATURE_NAMES.map((k) => clip![k]!));
      cue = this.def.cues.good;
    } else if (event?.type === "partial") {
      cue = this.def.cues.almost;
    }
    if (event) {
      this.repFrames = []; this.repSamples = []; this.peak = { p: -Infinity, touched: null };
      this.compMax = { lean: -Infinity, hiking: -Infinity, rotation: -Infinity };
    }
    if (cue && f.tMs - this.lastCueAt < (this.opt.cueCooldownMs ?? 2500) && event?.type !== "rep") cue = null;
    if (cue) this.lastCueAt = f.tMs;
    return {
      tMs: f.tMs, quality: q, raw, progress, phase: this.reps.phase, reps: this.reps.count, partials: this.reps.partials,
      event, verdict, cue, metrics, touched, comp, compCue, progressRaw, clip,
    };
  }
}

/** Calibrate rest/target from a recorded demonstration (e.g. therapist-guided): robust 5th/95th percentiles. */
export function calibrateFromSamples(values: readonly number[], direction: 1 | -1): Calibration {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length < 10) throw new Error("not enough tracked frames to calibrate");
  const q = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round((p / 100) * (v.length - 1))))]!;
  return direction === 1 ? { rest: q(5), target: q(95) } : { rest: q(95), target: q(5) };
}
