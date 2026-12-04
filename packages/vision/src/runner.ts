/**
 * Generic live exercise runner: frame → quality gate → signal → One Euro smoothing → calibrated progress → repetition
 * state machine → (optional) personal-model verdict on each completed repetition → cue.
 */
import { clipFeatures, FEATURE_NAMES } from "./clipFeatures";
import type { ExerciseDefinition, Localised } from "./exercises";
import { OneEuro } from "./filters";
import type { PersonalModel, Verdict } from "./personal";
import { checkQuality, type Framing, type Quality } from "./quality";
import { RepCounter, type RepEvent } from "./reps";
import { signal, type Side } from "./signals";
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
}

export interface RunnerOptions {
  side: Side;
  framing: Framing;
  calibration: Calibration;
  personalModel?: PersonalModel;
  cueCooldownMs?: number;
}

export class ExerciseRunner {
  private filt = new OneEuro(1.2, 0.03);
  private reps: RepCounter;
  private repFrames: Frame[] = [];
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
    const q = checkQuality(f, this.opt.framing, this.def.needsHand, this.def.poseLandmarks[this.opt.side], this.opt.side);
    const raw = q.ok ? signal(this.def.signals[this.opt.framing]!, f, this.opt.side) : NaN;
    const smooth = this.filt.filter(raw, f.tMs);
    const progress = this.progressOf(smooth);
    if (this.reps.phase !== "rest" || (Number.isFinite(progress) && progress >= this.def.rep.start)) this.repFrames.push(f);
    const event = this.reps.push(progress, f.tMs);
    let verdict: Verdict | null = null;
    let cue: Localised | null = null;
    if (event?.type === "rep") {
      if (this.opt.personalModel) {
        const feats = clipFeatures(this.repFrames);
        verdict = this.opt.personalModel.verdict(FEATURE_NAMES.map((k) => feats[k]));
      }
      cue = this.def.cues.good;
    } else if (event?.type === "partial") {
      cue = this.def.cues.almost;
    }
    if (event) this.repFrames = [];
    if (cue && f.tMs - this.lastCueAt < (this.opt.cueCooldownMs ?? 2500) && event?.type !== "rep") cue = null;
    if (cue) this.lastCueAt = f.tMs;
    return {
      tMs: f.tMs, quality: q, raw, progress, phase: this.reps.phase, reps: this.reps.count, partials: this.reps.partials,
      event, verdict, cue,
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
