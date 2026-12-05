/**
 * Mirror therapy (M6), 2D: the healthy side of the selfie view is reflected onto the affected side across a seam that
 * follows the person's own midline (shoulder midpoint for upper-body moves, the point between the wrists for hand
 * moves), so the reflection lines up with the body instead of the screen centre. Ported and adapted from remorehab
 * (MIT: canvas copy of the working half across the centre line, soft seam, paced sets with audio cues) and the
 * mirror-hand session script (choose the leading hand, mirrored sets, then the person's own turn, one question).
 *
 * Tracking always runs on the real (unmirrored) camera frame, so the affected side is measured even while the screen
 * shows the reflection. The session ends with a "your turn" segment without the mirror that records the affected
 * side's best effort, compared with the healthy side's range from the mirrored sets.
 *
 * Definitions are versioned and snapshot-tested (test/fixtures/mirror_moves.snapshot.json) like exercises.
 */
import { angleAt, dist, mid, type P2 } from "./geometry";
import { signal, type Side, type SignalName } from "./signals";
import { HAND, POSE, type Frame } from "./types";

export type MirrorFraming = "upper_body" | "close_up";
export interface MirrorMove {
  id: string;
  version: number;
  framing: MirrorFraming;
  signal: SignalName;
  /** One beat = one movement out and back, paced by the metronome. */
  paceSec: number;
  reps: number;
  sets: number;
  restSec: number;
  /** Beats in the final "your turn" segment (no mirror, affected side). */
  ownReps: number;
}

export const MIRROR_MOVES: MirrorMove[] = [
  { id: "mirror_open_hand", version: 2, framing: "close_up", signal: "hand_openness", paceSec: 4, reps: 8, sets: 2, restSec: 15, ownReps: 5 },
  { id: "mirror_wrist_lift", version: 1, framing: "close_up", signal: "wrist_extension", paceSec: 4, reps: 8, sets: 2, restSec: 15, ownReps: 5 },
  { id: "mirror_thumb_touch", version: 1, framing: "close_up", signal: "thumb_touch", paceSec: 3, reps: 8, sets: 2, restSec: 15, ownReps: 5 },
  { id: "mirror_arm_raise", version: 1, framing: "upper_body", signal: "arm_elevation", paceSec: 5, reps: 6, sets: 2, restSec: 20, ownReps: 4 },
  { id: "mirror_elbow_bend", version: 1, framing: "upper_body", signal: "elbow_angle", paceSec: 4, reps: 8, sets: 2, restSec: 15, ownReps: 5 },
  { id: "mirror_reach_side", version: 1, framing: "upper_body", signal: "reach_side", paceSec: 5, reps: 6, sets: 2, restSec: 20, ownReps: 4 },
];
export const mirrorMove = (id: string) => MIRROR_MOVES.find((m) => m.id === id);

export const otherSide = (s: Side): Side => (s === "left" ? "right" : "left");

/** Strict hand pick for mirror mode: only the hand labelled with that side (never "the first hand"). */
export function handOf(f: Frame, side: Side): readonly P2[] | null {
  const want = side === "left" ? "Left" : "Right";
  const i = f.handedness?.findIndex((h) => h === want) ?? -1;
  return i >= 0 ? f.hands[i as 0 | 1] : null;
}

/** The frame reduced to one side's hand, so `signal()` cannot fall back to the other hand. */
export function sideOnly(f: Frame, side: Side): Frame {
  const h = handOf(f, side);
  return { ...f, hands: [h, null], handedness: [h ? (side === "left" ? "Left" : "Right") : null, null] };
}

/**
 * One side's value of the move's signal (NaN when that side is not visible). Arm elevation normally uses the hip for the
 * trunk line; seated at a table the hips are often hidden, so mirror mode falls back to the image vertical (trunk
 * assumed upright, which the seated setup asks for).
 */
export function mirrorSignal(m: MirrorMove, f: Frame, side: Side): number {
  const v = signal(m.signal, sideOnly(f, side), side);
  if (m.signal !== "arm_elevation" || Number.isFinite(v)) return v;
  const [si, ei] = side === "left" ? [POSE.L_SHOULDER, POSE.L_ELBOW] : [POSE.R_SHOULDER, POSE.R_ELBOW];
  const sh = f.pose?.[si], el = f.pose?.[ei];
  if (!sh || !el || sh.visibility < 0.5 || el.visibility < 0.5) return NaN;
  return angleAt([sh.x, sh.y + 0.2], [sh.x, sh.y], [el.x, el.y]);
}

/**
 * The body midline in IMAGE x (0..1, unmirrored), or NaN. Upper body: shoulder midpoint. Close-up: midpoint of the two
 * wrists when both hands are seen.
 */
export function midlineX(f: Frame, framing: MirrorFraming): number {
  if (framing === "upper_body") {
    const l = f.pose?.[POSE.L_SHOULDER], r = f.pose?.[POSE.R_SHOULDER];
    if (l && r && l.visibility >= 0.5 && r.visibility >= 0.5) return (l.x + r.x) / 2;
    return NaN;
  }
  const a = handOf(f, "left"), b = handOf(f, "right");
  if (a && b && dist(a[HAND.WRIST]!, b[HAND.WRIST]!) > 0.05) return mid(a[HAND.WRIST]!, b[HAND.WRIST]!)[0];
  return NaN;
}

/** Object-fit: cover placement of a video in a W×H box. */
export function coverRect(vw: number, vh: number, W: number, H: number) {
  const s = Math.max(W / vw, H / vh);
  return { dx: (W - vw * s) / 2, dy: (H - vh * s) / 2, dw: vw * s, dh: vh * s };
}

/**
 * Where to draw the reflection, in display pixels. The display is a selfie (mirrored) view: image x → W - (dx + x·dw).
 * In the selfie view the person's right side is on the screen's right. `keep` is the screen half that shows the real
 * (healthy) side; the other half shows the healthy side reflected about `seam`. Reflecting the selfie view about the
 * seam equals drawing the UNmirrored video shifted by `shift` (= 2·seam − W), clipped to the reflected half.
 */
export function mirrorLayout(o: { vw: number; vh: number; W: number; H: number; seamImageX: number; affected: Side }) {
  const r = coverRect(o.vw, o.vh, o.W, o.H);
  const seam = Math.min(o.W * 0.85, Math.max(o.W * 0.15, o.W - (r.dx + o.seamImageX * r.dw)));
  const keep: "left" | "right" = o.affected === "left" ? "right" : "left";
  return { ...r, seam, keep, shift: 2 * seam - o.W };
}

/**
 * Light smoothing of the seam so it does not jitter with the landmarks (exponential, per frame), plus a manual offset
 * from the on-screen nudge buttons (kept while tracking continues). Falls back to the screen centre until a midline is
 * seen, and holds the last value when it is lost.
 */
export class SeamTracker {
  private x = NaN;
  private offset = 0;
  constructor(private readonly alpha = 0.15, private readonly fallback = 0.5) {}
  update(m: number): number {
    if (Number.isFinite(m)) this.x = Number.isFinite(this.x) ? this.x + this.alpha * (m - this.x) : m;
    return this.value;
  }
  nudge(dx: number) { this.offset = Math.max(-0.35, Math.min(0.35, this.offset + dx)); }
  get value() { return Math.min(0.85, Math.max(0.15, (Number.isFinite(this.x) ? this.x : this.fallback) + this.offset)); }
}

// --------------------------------------------------------------------------------------------- the paced session
export type MirrorPhase = "mirror" | "rest" | "own" | "done";
export interface MirrorTick {
  phase: MirrorPhase;
  set: number;         // 0-based
  rep: number;         // beats completed in this set / own segment
  /** 0..1 position in the current beat: 0..0.5 move out, 0.5..1 come back. */
  beat: number;
  restLeftSec: number;
  /** Sound/voice cues to play this tick. */
  cues: ("go" | "beat" | "set_end" | "own_start" | "done")[];
}

const pct = (xs: number[], q: number) => {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.round((q / 100) * (a.length - 1))))]! : NaN;
};
const range = (xs: number[]) => pct(xs, 95) - pct(xs, 5);

export interface MirrorResult {
  setsDone: number;
  beats: number;
  /** Beats in which the healthy side clearly moved (≥ half of its usual range). */
  beatsFollowed: number;
  healthyRange: number;
  /** Affected side's range while the mirror was shown (attempting along with it), NaN if never seen. */
  affectedRangeMirror: number;
  /** Affected side's best range in "your turn" (no mirror). */
  affectedRangeOwn: number;
  /** affectedRangeOwn / healthyRange (0..1+), NaN if either is unknown. */
  ownVsHealthy: number;
  affectedSeenShare: number;
}

/**
 * Time-driven state machine (pure; the screen calls `tick(nowMs)` every frame and `observe` with each tracking result).
 * Sets of paced beats with the mirror → rests in between → the own turn without the mirror → done.
 */
export class MirrorSession {
  private t0 = NaN;
  private lastBeat = -1;
  private lastPhaseKey = "";
  private healthy: number[] = [];
  private affMirror: number[] = [];
  private affOwn: number[] = [];
  private beatSamples = new Map<number, number[]>();
  private framesOwn = 0;
  private seenOwn = 0;
  private stoppedAt = NaN;

  constructor(readonly move: MirrorMove) {}

  private schedule(ms: number) {
    const m = this.move, set = m.reps * m.paceSec * 1000, rest = m.restSec * 1000;
    let t = ms;
    for (let s = 0; s < m.sets; s++) {
      if (t < set) return { phase: "mirror" as const, set: s, inPhase: t };
      t -= set;
      if (s < m.sets - 1) { if (t < rest) return { phase: "rest" as const, set: s, inPhase: t }; t -= rest; }
    }
    if (t < rest / 2) return { phase: "rest" as const, set: m.sets - 1, inPhase: t + rest / 2 }; // short pause before own turn
    t -= rest / 2;
    if (t < m.ownReps * m.paceSec * 1000) return { phase: "own" as const, set: m.sets, inPhase: t };
    return { phase: "done" as const, set: m.sets, inPhase: 0 };
  }

  /** Total planned duration in ms (for the progress bar). */
  get durationMs() {
    const m = this.move;
    return (m.sets * m.reps * m.paceSec + (m.sets - 1) * m.restSec + m.restSec / 2 + m.ownReps * m.paceSec) * 1000;
  }

  tick(nowMs: number): MirrorTick {
    if (!Number.isFinite(this.t0)) this.t0 = nowMs;
    const at = Number.isFinite(this.stoppedAt) ? this.stoppedAt : nowMs - this.t0;
    const s = this.schedule(at);
    const pace = this.move.paceSec * 1000;
    const cues: MirrorTick["cues"] = [];
    const key = `${s.phase}:${s.set}`;
    if (key !== this.lastPhaseKey) {
      if (s.phase === "mirror") cues.push("go");
      if (s.phase === "rest" && this.lastPhaseKey.startsWith("mirror")) cues.push("set_end");
      if (s.phase === "own") cues.push("own_start");
      if (s.phase === "done") cues.push("done");
      this.lastPhaseKey = key;
      this.lastBeat = -1;
    }
    let rep = 0, beat = 0;
    if (s.phase === "mirror" || s.phase === "own") {
      rep = Math.floor(s.inPhase / pace);
      beat = (s.inPhase % pace) / pace;
      if (rep !== this.lastBeat) { if (this.lastBeat >= 0 || rep > 0) cues.push("beat"); this.lastBeat = rep; }
    }
    const restLeftSec = s.phase === "rest" ? Math.ceil(this.restRemaining(at) / 1000) : 0;
    return { phase: s.phase, set: s.set, rep, beat, restLeftSec, cues };
  }

  private restRemaining(ms: number): number {
    const m = this.move, set = m.reps * m.paceSec * 1000, rest = m.restSec * 1000;
    let t = ms;
    for (let s = 0; s < m.sets; s++) {
      t -= set;
      if (t < 0) return 0;
      const r = s < m.sets - 1 ? rest : rest / 2;
      if (t < r) return r - t;
      t -= r;
    }
    return 0;
  }

  /** Feed one tracking result: values of the move's signal for the healthy and the affected side (NaN = not seen). */
  observe(tick: MirrorTick, healthy: number, affected: number) {
    if (tick.phase === "mirror") {
      if (Number.isFinite(healthy)) {
        this.healthy.push(healthy);
        const k = tick.set * 1000 + tick.rep;
        const arr = this.beatSamples.get(k) ?? [];
        arr.push(healthy);
        this.beatSamples.set(k, arr);
      }
      if (Number.isFinite(affected)) this.affMirror.push(affected);
    } else if (tick.phase === "own") {
      this.framesOwn++;
      if (Number.isFinite(affected)) { this.affOwn.push(affected); this.seenOwn++; }
    }
  }

  /** End early (the person pressed stop); results cover what was done. */
  stop(nowMs: number) { if (!Number.isFinite(this.stoppedAt)) this.stoppedAt = nowMs - this.t0; }

  result(): MirrorResult {
    const hr = range(this.healthy);
    const beats = [...this.beatSamples.values()];
    const followed = Number.isFinite(hr) && hr > 0 ? beats.filter((b) => range(b) >= 0.5 * hr).length : 0;
    const own = range(this.affOwn);
    const r2 = (x: number) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : NaN);
    return {
      setsDone: new Set([...this.beatSamples.keys()].map((k) => Math.floor(k / 1000))).size,
      beats: beats.length,
      beatsFollowed: followed,
      healthyRange: r2(hr),
      affectedRangeMirror: r2(range(this.affMirror)),
      affectedRangeOwn: r2(own),
      ownVsHealthy: Number.isFinite(own) && Number.isFinite(hr) && hr > 0 ? r2(own / hr) : NaN,
      affectedSeenShare: this.framesOwn ? r2(this.seenOwn / this.framesOwn) : 0,
    };
  }
}
