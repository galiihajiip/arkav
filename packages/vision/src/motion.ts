/**
 * M13 phone-as-sensor mode (ADR-0016): the phone strapped to the forearm (or upper arm) reports its orientation
 * (DeviceOrientationEvent beta/gamma, or gravity from DeviceMotionEvent), from which an arm angle is derived; reps are
 * counted with the same repetition state machine as the camera exercises and the range is estimated in degrees.
 * For when no camera angle works (e.g. lying in bed, poor light). Pure; the browser wiring lives in the web app.
 */
import { RepCounter } from "./reps";

export type MotionMove = "elbow_flex" | "shoulder_raise" | "forearm_rotation";
export interface MotionMoveDef { id: MotionMove; version: number; axis: "pitch" | "roll"; targetDeg: number; placement: "forearm" | "upper_arm" }
export const MOTION_MOVES: readonly MotionMoveDef[] = [
  { id: "elbow_flex", version: 1, axis: "pitch", targetDeg: 90, placement: "forearm" },
  { id: "shoulder_raise", version: 1, axis: "pitch", targetDeg: 90, placement: "upper_arm" },
  { id: "forearm_rotation", version: 1, axis: "roll", targetDeg: 80, placement: "forearm" },
];

/**
 * Tilt of the phone's long (y) axis above the horizontal ("pitch") or rotation about it ("roll"), in degrees, from the
 * gravity vector in device coordinates (what DeviceMotionEvent.accelerationIncludingGravity gives at rest).
 */
export function tiltFromGravity(g: { x: number; y: number; z: number }, axis: "pitch" | "roll"): number {
  const n = Math.hypot(g.x, g.y, g.z);
  if (!(n > 1e-6)) return NaN;
  return axis === "pitch"
    ? (Math.asin(Math.max(-1, Math.min(1, g.y / n))) * 180) / Math.PI
    : (Math.atan2(g.x, g.z) * 180) / Math.PI;
}

/** The same from DeviceOrientationEvent angles (beta: front-back tilt, gamma: left-right tilt), in degrees. */
export function tiltFromOrientation(e: { beta: number | null; gamma: number | null }, axis: "pitch" | "roll"): number {
  return axis === "pitch" ? (e.beta ?? NaN) : (e.gamma ?? NaN);
}

/** Smallest signed difference between two angles (handles the ±180° wrap of roll). */
export const angleDiff = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

export interface MotionState { angle: number; fromRest: number; progress: number; reps: number; romDeg: number; event: "rep" | "partial" | null }

export class MotionReps {
  private rest: number[] = [];
  private restAngle = NaN;
  // Phones are noisier than they look when strapped on with a sleeve: a lower target (60%) and a longer gap tolerance.
  private counter = new RepCounter({ start: 0.15, enter: 0.6, exit: 0.3, dwellMs: 200, gapMs: 1500 });
  private best = 0;
  private smooth = NaN;
  constructor(readonly move: MotionMoveDef, readonly targetDeg = move.targetDeg) {}
  get calibrated() { return Number.isFinite(this.restAngle); }
  /** Collect the resting angle (arm relaxed) for a moment before counting. */
  addRest(angle: number) { if (Number.isFinite(angle)) this.rest.push(angle); }
  finishRest(): boolean {
    if (this.rest.length < 5) return false;
    const s = [...this.rest].sort((a, b) => a - b);
    this.restAngle = s[Math.floor(s.length / 2)]!;
    return true;
  }
  push(angle: number, tMs: number): MotionState {
    this.smooth = Number.isFinite(this.smooth) && Number.isFinite(angle) ? 0.7 * this.smooth + 0.3 * angle : angle;
    const from = Math.abs(angleDiff(this.smooth, this.restAngle));
    const progress = Number.isFinite(from) ? from / this.targetDeg : NaN;
    if (Number.isFinite(from)) this.best = Math.max(this.best, from);
    const ev = this.counter.push(progress, tMs);
    return { angle: this.smooth, fromRest: from, progress, reps: this.counter.count, romDeg: Math.round(this.best), event: ev && ev.type !== "aborted" ? ev.type : null };
  }
}
