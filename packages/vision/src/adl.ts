/**
 * M12 daily-activity (ADL) tasks with real household objects (ADR-0016): lift an empty cup to the mouth, scoop with a
 * spoon from a bowl, move an object between two places.
 *
 * BM-OBJ-1 showed that object detectors find a cup, bowl or bottle standing on a table reasonably well but often lose it
 * while it is held (hand in front of it: a held bottle was found in 22–24% of frames). So the object detector only
 * *locates* the object before and between movements; the phases are segmented from the hand and body landmarks, which
 * stay reliable during the grasp:
 *
 *   reach → grasp (hand settles at the object) → transport (hand carries it away) → goal (mouth, or the new place)
 *         → return / release (hand settles again) → repetition done
 *
 * Measures per repetition: phase durations, transport straightness (path ÷ distance), number of speed peaks
 * (sub-movements) and LDLJ smoothness of the hand path, and the largest trunk shift (compensation), in shoulder widths.
 * Pure and deterministic; tested on the VR-AOT "Move Can" avatar clip and synthetic cup and spoon movements.
 */
import { dist, mid, type P2 } from "./geometry";
import type { Localised } from "./exercises";
import { pickHand, type Side } from "./signals";
import { POSE, type Frame } from "./types";

export type AdlTaskId = "adl_cup_to_mouth" | "adl_spoon_scoop" | "adl_move_object";
export type AdlPhase = "rest" | "reach" | "grasp" | "transport" | "goal" | "return";

export interface AdlTask {
  id: AdlTaskId; version: number;
  title: Localised; instruction: Localised; setup: Localised; safety: Localised;
  /** COCO classes that count as the task's object (detector output names). */
  objects: readonly string[];
  /** Where the hand has to take the object: the mouth, or anywhere at least `minMove` shoulder widths away. */
  goal: "mouth" | "elsewhere";
  /** Does the object stay put (a bowl) or travel with the hand (a cup)? */
  objectMoves: boolean;
  defaultReps: number;
}

export const ADL_TASKS: readonly AdlTask[] = [
  {
    id: "adl_cup_to_mouth", version: 2, goal: "mouth", objectMoves: true, defaultReps: 5,
    objects: ["cup", "bottle", "wine glass", "vase"],
    title: { id: "Gelas ke mulut", en: "Cup to the mouth" },
    instruction: { id: "Raih gelas plastik kosong, angkat ke mulut seperti minum, lalu letakkan kembali di meja.", en: "Reach for the empty plastic cup, lift it to your mouth as if drinking, then put it back on the table." },
    setup: { id: "Letakkan gelas plastik kosong di meja, di depan tangan yang dilatih.", en: "Put an empty plastic cup on the table in front of the hand you are training." },
    safety: { id: "Hanya gelas plastik kosong yang tidak mudah pecah. Duduk di kursi yang stabil. Sesi awal ditemani pendamping.", en: "Only an empty, unbreakable plastic cup. Sit on a stable chair. Have someone with you for the first sessions." },
  },
  {
    id: "adl_spoon_scoop", version: 1, goal: "mouth", objectMoves: false, defaultReps: 5,
    objects: ["bowl", "cup"],
    title: { id: "Menyendok dari mangkuk", en: "Scooping from a bowl" },
    instruction: { id: "Pegang sendok, ambil dari mangkuk, bawa ke mulut, lalu kembali ke mangkuk.", en: "Hold the spoon, scoop from the bowl, bring it to your mouth, then back to the bowl." },
    setup: { id: "Letakkan mangkuk plastik kosong di meja, di depan tangan yang dilatih. Pegang sendok.", en: "Put an empty plastic bowl on the table in front of the hand you are training. Hold a spoon." },
    safety: { id: "Mangkuk dan sendok plastik, tanpa makanan atau minuman. Duduk. Jangan menelan apa pun saat latihan.", en: "Plastic bowl and spoon, with no food or drink. Sit down. Do not swallow anything while practising." },
  },
  {
    id: "adl_move_object", version: 1, goal: "elsewhere", objectMoves: true, defaultReps: 6,
    objects: ["cup", "bottle", "wine glass", "vase", "bowl", "book", "cell phone", "remote", "apple", "orange"],
    title: { id: "Memindahkan benda", en: "Moving an object" },
    instruction: { id: "Angkat benda ke tempat lain di meja, lepaskan, lalu pindahkan kembali.", en: "Lift the object to another place on the table, let go, then move it back." },
    setup: { id: "Letakkan benda ringan yang tidak mudah pecah (gelas plastik, botol kosong) di meja.", en: "Put a light, unbreakable object (plastic cup, empty bottle) on the table." },
    safety: { id: "Benda ringan dan tidak mudah pecah. Duduk. Jangan memaksa jangkauan yang terasa sakit.", en: "A light, unbreakable object. Sit down. Do not force a painful reach." },
  },
];
export const adlTaskById = (id: string) => ADL_TASKS.find((t) => t.id === id);

export interface Detection { name: string; score: number; box: [number, number, number, number] /* x, y, w, h normalised */ }

/** The task object's position from detections over a few frames (median centre of the best-scoring matches). */
export function locateObject(task: AdlTask, frames: readonly (readonly Detection[])[], minScore = 0.25): { at: P2; box: Detection["box"]; seen: number } | null {
  const hits: Detection[] = [];
  for (const ds of frames) {
    const best = ds.filter((d) => task.objects.includes(d.name) && d.score >= minScore).sort((a, b) => b.score - a.score)[0];
    if (best) hits.push(best);
  }
  if (hits.length < Math.max(2, Math.ceil(frames.length * 0.2))) return null;
  const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]!; };
  const cx = med(hits.map((d) => d.box[0] + d.box[2] / 2)), cy = med(hits.map((d) => d.box[1] + d.box[3] / 2));
  const box = hits.sort((a, b) => dist([a.box[0] + a.box[2] / 2, a.box[1] + a.box[3] / 2], [cx, cy]) - dist([b.box[0] + b.box[2] / 2, b.box[1] + b.box[3] / 2], [cx, cy]))[0]!.box;
  return { at: [cx, cy], box, seen: hits.length };
}

/** Palm centre of the exercised hand (hand landmarks), or a point beyond the wrist along the forearm (pose only). */
export function gripPoint(f: Frame, side: Side): P2 | null {
  const wr = f.pose?.[side === "left" ? POSE.L_WRIST : POSE.R_WRIST];
  const el = f.pose?.[side === "left" ? POSE.L_ELBOW : POSE.R_ELBOW];
  // The hand nearest the body's wrist on that side (more robust than handedness labels when both hands are seen).
  let h = pickHand(f, side);
  if (wr && f.hands[0] && f.hands[1]) {
    const d = (x: readonly P2[]) => dist(x[0]!, [wr.x, wr.y]);
    h = d(f.hands[0]) <= d(f.hands[1]) ? f.hands[0] : f.hands[1];
  }
  if (h) {
    const ids = [0, 5, 9, 13, 17];
    return [ids.reduce((s, i) => s + h![i]![0], 0) / ids.length, ids.reduce((s, i) => s + h![i]![1], 0) / ids.length];
  }
  if (wr && el && Number.isFinite(wr.x) && (wr.visibility ?? 1) > 0.4) return [wr.x + 0.35 * (wr.x - el.x), wr.y + 0.35 * (wr.y - el.y)];
  return null;
}

export interface AdlOptions {
  /** Hand speed (shoulder widths / s) above which it is moving, below `still` it is settled. */
  moving?: number; still?: number;
  /** A settle counts after this long. */
  dwellMs?: number;
  /** Radius around the object / mouth, in shoulder widths. */
  objectRadius?: number; mouthRadius?: number;
  /** Minimum path before a grasp counts (so a hand resting by the object is not a grasp). */
  minReach?: number;
  /** Minimum displacement of the object for "elsewhere". */
  minMove?: number;
}
const DEF: Required<AdlOptions> = { moving: 0.35, still: 0.28, dwellMs: 300, objectRadius: 0.9, mouthRadius: 1.1, minReach: 0.25, minMove: 0.5 };

export interface AdlRep {
  idx: number; success: boolean;
  /** Phase durations (ms). */
  reachMs: number; graspMs: number; transportMs: number; goalMs: number; returnMs: number; totalMs: number;
  /** Transport path length ÷ straight distance (1 = straight); speed peaks (sub-movements); LDLJ of reach + transport. */
  pathRatio: number; peaks: number; ldlj: number;
  /** Largest trunk shift from the resting posture during the repetition (shoulder widths). */
  trunkShift: number;
  startMs: number; endMs: number;
}

export interface AdlState {
  phase: AdlPhase; reps: number; event: AdlRep | null;
  /** Where the object is believed to be now (normalised image coordinates), and the goal point. */
  object: P2 | null; goal: P2 | null;
  hand: P2 | null; speed: number;
}

/**
 * Phase segmentation for one task. Feed frames in order; set the object position first (locateObject or a tap).
 */
export class AdlTracker {
  private o: Required<AdlOptions>;
  private phase: AdlPhase = "rest";
  private object: P2 | null = null;
  private prev: { t: number; p: P2 } | null = null;
  private recent: { t: number; p: P2 }[] = [];
  private ready = false;
  private speedS = 0;
  private stillSince: number | null = null;
  private sw = NaN;
  private trunk0: P2 | null = null;
  private reps: AdlRep[] = [];
  private cur: { start: number; marks: Partial<Record<AdlPhase, number>>; path: P2[]; tv: { t: number; v: number }[]; reachPath: number; graspAt: P2 | null; goalHit: boolean; trunk: number; d0: number } | null = null;
  constructor(readonly task: AdlTask, readonly side: Side, opts: AdlOptions = {}) { this.o = { ...DEF, ...opts }; }

  setObject(p: P2 | null) { this.object = p; }
  get objectAt() { return this.object; }
  get results(): readonly AdlRep[] { return this.reps; }

  /** Update the object position from a detection near where it is expected (after a move, or a better sighting). */
  observeObjects(ds: readonly Detection[]) {
    if (!this.object || this.phase === "transport" || this.phase === "goal" || this.phase === "grasp") return;
    const near = ds.filter((d) => this.task.objects.includes(d.name) && d.score >= 0.3)
      .map((d) => ({ d, c: [d.box[0] + d.box[2] / 2, d.box[1] + d.box[3] / 2] as P2 }))
      .filter((x) => dist(x.c, this.object!) < 1.2 * (Number.isFinite(this.sw) ? this.sw : 0.15))
      .sort((a, b) => b.d.score - a.d.score)[0];
    if (near) this.object = [0.7 * this.object[0] + 0.3 * near.c[0], 0.7 * this.object[1] + 0.3 * near.c[1]];
  }

  push(f: Frame): AdlState {
    const ls = f.pose?.[POSE.L_SHOULDER], rs = f.pose?.[POSE.R_SHOULDER];
    if (ls && rs && Number.isFinite(ls.x) && Number.isFinite(rs.x)) {
      const w = dist([ls.x, ls.y], [rs.x, rs.y]);
      this.sw = Number.isFinite(this.sw) ? 0.95 * this.sw + 0.05 * w : w;
    }
    const sw = Number.isFinite(this.sw) && this.sw > 0.02 ? this.sw : 0.15;
    const trunk = ls && rs ? mid([ls.x, ls.y], [rs.x, rs.y]) : null;
    const mouthL = f.pose?.[9], mouthR = f.pose?.[10];
    const mouth: P2 | null = mouthL && mouthR ? mid([mouthL.x, mouthL.y], [mouthR.x, mouthR.y]) : null;
    const goal = this.task.goal === "mouth" ? mouth : null;
    const raw = gripPoint(f, this.side);
    let event: AdlRep | null = null;
    if (!raw) return this.state(null, goal, event);
    // Running median over the last ≤ 350 ms (at most 5 frames): landmark jitter (and a hand briefly swapped for the
    // other) is not movement, while slow trackers (2–3 fps on a busy CPU) are not smeared over seconds.
    this.recent.push({ t: f.tMs, p: raw });
    while (this.recent.length > 5 || (this.recent.length > 1 && f.tMs - this.recent[0]!.t > 350)) this.recent.shift();
    const med = (k: 0 | 1) => [...this.recent].map((q) => q.p[k]).sort((a, b) => a - b)[this.recent.length >> 1]!;
    const p: P2 = [med(0), med(1)];

    // Smoothed hand speed in shoulder widths per second.
    if (this.prev && f.tMs > this.prev.t) {
      const dt = (f.tMs - this.prev.t) / 1000;
      const v = dist(p, this.prev.p) / sw / dt;
      // Time-based smoothing (τ = 120 ms), so a slow tracker does not make the speed lag by seconds.
      const a = 1 - Math.exp(-dt / 0.12);
      this.speedS += a * (Math.min(v, 20) - this.speedS);
    }
    this.prev = { t: f.tMs, p };
    const moving = this.speedS > this.o.moving, still = this.speedS < this.o.still;
    if (still) this.stillSince ??= f.tMs; else this.stillSince = null;
    const settled = this.stillSince !== null && f.tMs - this.stillSince >= this.o.dwellMs;
    if (this.phase === "rest" && settled && trunk) this.trunk0 = trunk; // resting posture, refreshed while at rest
    if (settled) this.ready = true; // a first settle before the first reach
    const nearObj = this.object ? dist(p, this.object) / sw < this.o.objectRadius : false;
    const atGoal = goal ? dist(p, goal) / sw < this.o.mouthRadius : false;
    const c = this.cur;
    if (c) {
      const last = c.path[c.path.length - 1]!;
      if (this.phase === "reach") c.reachPath += dist(p, last) / sw;
      c.path.push(p);
      c.tv.push({ t: f.tMs, v: this.speedS });
      if (trunk && this.trunk0) c.trunk = Math.max(c.trunk, dist(trunk, this.trunk0) / sw);
    }
    const enter = (ph: AdlPhase) => { this.phase = ph; if (this.cur) this.cur.marks[ph] ??= f.tMs; };

    switch (this.phase) {
      case "rest":
        if (moving && this.ready) {
          this.cur = { start: f.tMs, marks: { reach: f.tMs }, path: [p], tv: [{ t: f.tMs, v: this.speedS }], reachPath: 0, graspAt: null, goalHit: false, trunk: 0,
            d0: this.object ? dist(p, this.object) / sw : NaN };
          this.phase = "reach";
        }
        break;
      case "reach":
        // A grasp: the hand settles at the object after a real reach *towards* it (so moving away from an object that
        // sits near the resting hand is not a grasp). Without a known object, any settle after a reach.
        if (settled && c && c.reachPath >= this.o.minReach && (!this.object || (nearObj && (c.d0 - dist(p, this.object) / sw >= 0.2 || dist(p, this.object) / sw < 0.35)))) {
          enter("grasp"); c.graspAt = p;
        }
        else if (settled && c && c.reachPath < this.o.minReach) { this.phase = "rest"; this.cur = null; } // a fidget
        else if (settled && c) { this.phase = "rest"; this.cur = null; }                                    // reached elsewhere
        break;
      case "grasp":
        if (moving && c?.graspAt) enter("transport");
        break;
      case "transport":
        if (c && atGoal) { c.goalHit = true; enter("goal"); }
        else if (c && settled && this.task.goal === "elsewhere") {
          const moved = c.graspAt ? dist(p, c.graspAt) / sw : 0;
          if (moved >= this.o.minMove) { c.goalHit = true; enter("return"); event = this.finish(f.tMs, p); }
          else enter("grasp"); // put down nearby: still holding it, keep waiting
        } else if (c && settled && this.task.goal === "mouth") enter("return"); // stopped short of the mouth: coming back
        break;
      case "goal":
        if (!atGoal && moving) enter("return");
        break;
      case "return":
        if (this.cur && this.task.id === "adl_spoon_scoop" && nearObj && settled) { event = this.finish(f.tMs, p); }
        else if (this.cur && this.task.id !== "adl_spoon_scoop" && settled) { event = this.finish(f.tMs, p); }
        else if (!this.cur && settled) this.phase = "rest";
        break;
    }
    return this.state(p, goal, event);
  }

  private finish(t: number, p: P2): AdlRep {
    const c = this.cur!;
    const m = c.marks;
    const span = (a: AdlPhase, b: number | undefined) => (m[a] !== undefined && b !== undefined ? Math.max(0, b - m[a]!) : 0);
    const sw = Number.isFinite(this.sw) ? this.sw : 0.15;
    // Transport straightness and sub-movements from the grasp to the goal / release.
    const tStart = m.transport ?? c.start, tEnd = m.goal ?? m.return ?? t;
    const idxS = Math.max(0, c.tv.findIndex((x) => x.t >= tStart)), idxE = Math.max(idxS + 1, c.tv.findIndex((x) => x.t >= tEnd));
    const seg = c.path.slice(idxS, idxE + 1);
    let len = 0;
    for (let i = 1; i < seg.length; i++) len += dist(seg[i]!, seg[i - 1]!);
    const straight = seg.length > 1 ? dist(seg[seg.length - 1]!, seg[0]!) : 0;
    const v = c.tv.slice(0, idxE + 1);
    // Sub-movements: rises above half the peak speed after dropping below a third of it (hysteresis against jitter).
    let peaks = 0, armed = true;
    const vmax = Math.max(...v.map((x) => x.v));
    for (const x of v) {
      if (armed && x.v > 0.5 * vmax) { peaks++; armed = false; }
      else if (!armed && x.v < 0.33 * vmax) armed = true;
    }
    const rep: AdlRep = {
      idx: this.reps.length, success: c.goalHit,
      reachMs: span("reach", m.grasp), graspMs: span("grasp", m.transport), transportMs: span("transport", m.goal ?? m.return),
      goalMs: span("goal", m.return), returnMs: span("return", t), totalMs: t - c.start,
      pathRatio: straight > 0.05 * sw ? Math.round((len / straight) * 100) / 100 : NaN, peaks,
      ldlj: ldljOf(v), trunkShift: Math.round(c.trunk * 1000) / 1000, startMs: c.start, endMs: t,
    };
    this.reps.push(rep);
    if (this.task.objectMoves && this.task.goal === "elsewhere") this.object = p; // the object is where it was put down
    this.cur = null;
    // After a cup returns to the table it is wherever it was put down; the spoon's bowl stays put.
    if (this.task.id === "adl_cup_to_mouth") this.object = p;
    this.phase = "rest";
    this.stillSince = t;
    if (this.task.id === "adl_spoon_scoop") {
      // Back in the bowl is also the next scoop: the next repetition starts holding the spoon at the bowl.
      this.cur = { start: t, marks: { grasp: t }, path: [p], tv: [{ t, v: 0 }], reachPath: this.o.minReach, graspAt: p, goalHit: false, trunk: 0, d0: 0 };
      this.phase = "grasp";
    }
    return rep;
  }

  private state(hand: P2 | null, goal: P2 | null, event: AdlRep | null): AdlState {
    return { phase: this.phase, reps: this.reps.length, event, object: this.object, goal, hand, speed: this.speedS };
  }
}

/** LDLJ of a speed profile (same definition as metrics.ts, on speed instead of progress). */
export function ldljOf(v: readonly { t: number; v: number }[]): number {
  if (v.length < 4) return NaN;
  const T = (v[v.length - 1]!.t - v[0]!.t) / 1000;
  const peak = Math.max(...v.map((x) => x.v));
  if (T <= 0 || peak < 1e-6) return NaN;
  let integral = 0;
  for (let i = 1; i < v.length - 1; i++) {
    const a = (v[i]!.t - v[i - 1]!.t) / 1000, b = (v[i + 1]!.t - v[i]!.t) / 1000;
    if (a <= 0 || b <= 0) continue;
    const j = ((v[i + 1]!.v - v[i]!.v) / b - (v[i]!.v - v[i - 1]!.v) / a) / ((a + b) / 2);
    integral += j * j * ((a + b) / 2);
  }
  return integral > 0 ? Math.round(-Math.log((T ** 3 / peak ** 2) * integral) * 100) / 100 : NaN;
}

/** Per-rep numbers for the sync payload (rounded; NaN dropped). */
export function adlFeatures(r: AdlRep): Record<string, number> {
  const out: Record<string, number> = {
    success: r.success ? 1 : 0, reach_ms: r.reachMs, grasp_ms: r.graspMs, transport_ms: r.transportMs, goal_ms: r.goalMs,
    return_ms: r.returnMs, total_ms: r.totalMs, peaks: r.peaks, trunk_shift: r.trunkShift,
  };
  if (Number.isFinite(r.pathRatio)) out.path_ratio = r.pathRatio;
  if (Number.isFinite(r.ldlj)) out.ldlj = r.ldlj;
  return out;
}
