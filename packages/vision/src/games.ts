/**
 * Hand games: pure engines (no DOM), driven by per-frame inputs, so they are unit-tested and the UI only draws state.
 *
 * - BloomGame ("Bunga Mekar"): open the hand to make a flower bloom and hold it open; close to start the next one.
 *   Trains finger extension, the hardest movement after stroke. Inspired by telerehab's Open/Close and Butterfly
 *   Garden designs (owner permission; CREDITS.md), with original visuals.
 * - CatchGame ("Tangkap Kupu-kupu"): move the hand to a butterfly, pinch to catch it, carry it to the flower and open
 *   the fingers to let it go: a reach–grasp–release functional task proxy. Cursor tremor damping (EMA) and pinch
 *   hysteresis follow Therapeutic-Hand-Rehab-Game (owner permission).
 *
 * Both have three levels and adapt automatically: over the last 5 rounds, ≥ 80% success moves up one level and ≤ 40%
 * moves down, so the game stays achievable ("generous at easy", never punishing).
 */
import type { P2 } from "./geometry";

export type Level = 1 | 2 | 3;
export interface Adapt { level: Level; changed: "up" | "down" | null }

export class LevelAdapter {
  private window: boolean[] = [];
  constructor(public level: Level = 1, private size = 5) {}
  record(success: boolean): Adapt {
    this.window.push(success);
    if (this.window.length > this.size) this.window.shift();
    if (this.window.length < this.size) return { level: this.level, changed: null };
    const rate = this.window.filter(Boolean).length / this.window.length;
    if (rate >= 0.8 && this.level < 3) { this.level = (this.level + 1) as Level; this.window = []; return { level: this.level, changed: "up" }; }
    if (rate <= 0.4 && this.level > 1) { this.level = (this.level - 1) as Level; this.window = []; return { level: this.level, changed: "down" }; }
    return { level: this.level, changed: null };
  }
}

// ---- Bloom ------------------------------------------------------------------------------------------------------

export const BLOOM_LEVELS: Record<Level, { target: number; holdMs: number }> = {
  1: { target: 0.6, holdMs: 400 },
  2: { target: 0.8, holdMs: 900 },
  3: { target: 0.95, holdMs: 1500 },
};
const BLOOM_REST = 0.3;

export interface BloomState {
  level: Level;
  bloom: number;           // 0..1 visual opening of the current flower
  holdProgress: number;    // 0..1 of the hold time
  phase: "close" | "open" | "holding" | "bloomed";
  bloomed: number;         // flowers completed
  rounds: number;
  event: "bloomed" | "missed" | null;
  adapt: Adapt | null;
}

export class BloomGame {
  private adapter: LevelAdapter;
  private phase: BloomState["phase"] = "close";
  private holdSince = NaN;
  private bloomed = 0;
  private rounds = 0;
  constructor(level: Level = 1) { this.adapter = new LevelAdapter(level); }

  push(progress: number, tMs: number): BloomState {
    const cfg = BLOOM_LEVELS[this.adapter.level];
    let event: BloomState["event"] = null;
    let adapt: Adapt | null = null;
    const p = Number.isFinite(progress) ? progress : 0;
    switch (this.phase) {
      case "close":
        if (p >= BLOOM_REST) this.phase = "open";
        break;
      case "open":
        if (p >= cfg.target) { this.phase = "holding"; this.holdSince = tMs; }
        else if (p < BLOOM_REST) {
          this.phase = "close"; this.rounds++; event = "missed"; adapt = this.adapter.record(false);
        }
        break;
      case "holding":
        if (p < cfg.target) { this.phase = "open"; this.holdSince = NaN; }
        else if (tMs - this.holdSince >= cfg.holdMs) {
          this.phase = "bloomed"; this.bloomed++; this.rounds++; event = "bloomed"; adapt = this.adapter.record(true);
        }
        break;
      case "bloomed":
        if (p < BLOOM_REST) this.phase = "close";
        break;
    }
    const level = this.adapter.level;
    const hold = this.phase === "holding" ? Math.min(1, (tMs - this.holdSince) / BLOOM_LEVELS[level].holdMs) : this.phase === "bloomed" ? 1 : 0;
    return {
      level, bloom: this.phase === "bloomed" ? 1 : Math.max(0, Math.min(1, p / BLOOM_LEVELS[level].target)),
      holdProgress: hold, phase: this.phase, bloomed: this.bloomed, rounds: this.rounds, event, adapt,
    };
  }
}

// ---- Catch (reach – grasp – release) ----------------------------------------------------------------------------

export const CATCH_LEVELS: Record<Level, { targetR: number; dropR: number; grab: number; release: number; smoothing: number; timeLimitMs: number }> = {
  1: { targetR: 0.16, dropR: 0.2, grab: 0.6, release: 0.4, smoothing: 0.6, timeLimitMs: 25_000 },
  2: { targetR: 0.12, dropR: 0.15, grab: 0.7, release: 0.45, smoothing: 0.45, timeLimitMs: 18_000 },
  3: { targetR: 0.08, dropR: 0.11, grab: 0.78, release: 0.5, smoothing: 0.3, timeLimitMs: 12_000 },
};

export interface CatchState {
  level: Level;
  cursor: P2 | null;       // damped pinch point, display coordinates (0..1, already mirrored)
  target: P2;              // butterfly position (moves with the cursor while carried)
  drop: P2;                // flower position
  phase: "reach" | "carry" | "done";
  grabbing: boolean;
  caught: number;
  rounds: number;
  event: "caught" | "released" | "dropped" | "timeout" | null;
  adapt: Adapt | null;
}

/** Small deterministic RNG (mulberry32) so rounds are reproducible in tests and demos. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CatchGame {
  private adapter: LevelAdapter;
  private rand: () => number;
  private cursor: P2 | null = null;
  private grabbing = false;
  private phase: CatchState["phase"] = "reach";
  private home: P2 = [0.3, 0.4];
  private target: P2 = [0.3, 0.4];
  private drop: P2 = [0.7, 0.6];
  private roundStart = NaN;
  private caught = 0;
  private rounds = 0;

  /** `side`: the hand used; the flower is placed toward the body midline so the task crosses the workspace. */
  constructor(level: Level = 1, seed = 1, private side: "left" | "right" = "right") {
    this.adapter = new LevelAdapter(level);
    this.rand = rng(seed);
    this.newRound(NaN);
  }

  private newRound(tMs: number) {
    const m = 0.18; // keep targets away from the edges (reachable, never under the stop button)
    const r = () => m + this.rand() * (1 - 2 * m);
    // Display is mirrored: the user's right hand appears on the right of the screen.
    const handSide = this.side === "right" ? 0.62 + this.rand() * 0.2 : 0.18 + this.rand() * 0.2;
    this.home = [handSide, r() * 0.6 + 0.1];
    this.target = this.home;
    this.drop = [this.side === "right" ? 0.25 + this.rand() * 0.2 : 0.55 + this.rand() * 0.2, 0.45 + this.rand() * 0.25];
    this.phase = "reach";
    this.roundStart = tMs;
  }

  /** `point`: pinch point in display coordinates (mirrored); `closeness`: 0 open … 1 touching. */
  push(point: P2 | null, closeness: number, tMs: number): CatchState {
    const cfg = CATCH_LEVELS[this.adapter.level];
    let event: CatchState["event"] = null;
    let adapt: Adapt | null = null;
    if (!Number.isFinite(this.roundStart)) this.roundStart = tMs;
    if (point) {
      const a = 1 - cfg.smoothing; // EMA tremor damping: heavier smoothing at easy levels
      this.cursor = this.cursor ? [a * point[0] + (1 - a) * this.cursor[0], a * point[1] + (1 - a) * this.cursor[1]] : point;
    }
    const c = Number.isFinite(closeness) ? closeness : 0;
    // Pinch hysteresis: grab above `grab`, let go only below `release`, so a trembling pinch does not flicker.
    if (!this.grabbing && c >= cfg.grab) this.grabbing = true;
    else if (this.grabbing && c <= cfg.release) this.grabbing = false;
    const near = (p: P2, r: number) => this.cursor !== null && Math.hypot(this.cursor[0] - p[0], this.cursor[1] - p[1]) <= r;

    if (this.phase === "reach") {
      if (this.grabbing && near(this.target, cfg.targetR)) { this.phase = "carry"; event = "caught"; }
    } else if (this.phase === "carry") {
      if (this.cursor) this.target = this.cursor;
      if (!this.grabbing) {
        if (near(this.drop, cfg.dropR)) {
          this.caught++; this.rounds++; event = "released";
          adapt = this.adapter.record(tMs - this.roundStart <= CATCH_LEVELS[this.adapter.level].timeLimitMs);
          this.phase = "done";
        } else { this.target = this.home; this.phase = "reach"; event = "dropped"; }
      }
    } else if (this.phase === "done" && !this.grabbing) {
      this.newRound(tMs);
    }
    if (this.phase === "reach" && tMs - this.roundStart > cfg.timeLimitMs * 2) {
      // Too long without success: count a gentle miss and offer a new, easier-placed butterfly.
      this.rounds++; event = "timeout"; adapt = this.adapter.record(false); this.newRound(tMs);
    }
    return {
      level: this.adapter.level, cursor: this.cursor, target: this.target, drop: this.drop, phase: this.phase,
      grabbing: this.grabbing, caught: this.caught, rounds: this.rounds, event, adapt,
    };
  }
}

// ---- Reach & pop (upper limb) -----------------------------------------------------------------------------------

export const POP_LEVELS: Record<Level, { reach: number; radius: number; dwellMs: number; timeLimitMs: number }> = {
  1: { reach: 0.5, radius: 0.12, dwellMs: 150, timeLimitMs: 20_000 },
  2: { reach: 0.7, radius: 0.09, dwellMs: 250, timeLimitMs: 15_000 },
  3: { reach: 0.9, radius: 0.07, dwellMs: 400, timeLimitMs: 10_000 },
};

export interface PopState {
  level: Level;
  cursor: P2 | null;
  bubble: P2;
  bubbleR: number;
  popped: number;
  rounds: number;
  touching: number; // 0..1 of the dwell needed to pop
  event: "popped" | "timeout" | null;
  adapt: Adapt | null;
}

/**
 * Reach-and-pop (reach-and-rise / CogniCare reach games, owner permission): bubbles appear inside the person's own
 * reach envelope (`armLen`, measured during calibration, as a fraction set by the level) on the trained side; the
 * wrist is the cursor. `amplify` ≥ 1 scales the wrist's distance from the shoulder so small movements reach further
 * (motion amplification: a training aid, recorded as such).
 */
export class ReachPopGame {
  private adapter: LevelAdapter;
  private rand: () => number;
  private bubble: P2 = [0.5, 0.5];
  private since = NaN;
  private roundStart = NaN;
  private popped = 0;
  private rounds = 0;
  private cursor: P2 | null = null;
  constructor(level: Level = 1, seed = 1, private side: "left" | "right" = "right", private amplify = 1) {
    this.adapter = new LevelAdapter(level);
    this.rand = rng(seed);
  }

  private place(shoulder: P2, armLen: number) {
    const cfg = POP_LEVELS[this.adapter.level];
    // Angles from straight down (0) to overhead (π), toward the trained side; display is mirrored.
    const dir = this.side === "right" ? 1 : -1;
    const a = (0.25 + this.rand() * 0.55) * Math.PI;
    const r = armLen * cfg.reach * (0.85 + this.rand() * 0.15);
    const x = Math.min(0.92, Math.max(0.08, shoulder[0] + dir * Math.sin(a) * r));
    const y = Math.min(0.85, Math.max(0.1, shoulder[1] + Math.cos(a) * r));
    this.bubble = [x, y];
  }

  /** `shoulder`/`wrist` in display coordinates (mirrored); `armLen` in the same units. */
  push(shoulder: P2 | null, wrist: P2 | null, armLen: number, tMs: number): PopState {
    const cfg = POP_LEVELS[this.adapter.level];
    let event: PopState["event"] = null;
    let adapt: Adapt | null = null;
    if (!Number.isFinite(this.roundStart) && shoulder) { this.place(shoulder, armLen); this.roundStart = tMs; }
    if (shoulder && wrist) {
      const a = Math.max(1, this.amplify);
      this.cursor = [shoulder[0] + (wrist[0] - shoulder[0]) * a, shoulder[1] + (wrist[1] - shoulder[1]) * a];
    }
    const near = this.cursor !== null && Math.hypot(this.cursor[0] - this.bubble[0], this.cursor[1] - this.bubble[1]) <= cfg.radius;
    if (near) { if (!Number.isFinite(this.since)) this.since = tMs; } else this.since = NaN;
    const touching = near ? Math.min(1, (tMs - this.since) / cfg.dwellMs) : 0;
    if (touching >= 1 && shoulder) {
      this.popped++; this.rounds++; event = "popped";
      adapt = this.adapter.record(tMs - this.roundStart <= cfg.timeLimitMs);
      this.place(shoulder, armLen); this.roundStart = tMs; this.since = NaN;
    } else if (Number.isFinite(this.roundStart) && tMs - this.roundStart > cfg.timeLimitMs * 2 && shoulder) {
      this.rounds++; event = "timeout"; adapt = this.adapter.record(false);
      this.place(shoulder, armLen); this.roundStart = tMs;
    }
    return { level: this.adapter.level, cursor: this.cursor, bubble: this.bubble, bubbleR: POP_LEVELS[this.adapter.level].radius,
      popped: this.popped, rounds: this.rounds, touching, event, adapt };
  }
}
