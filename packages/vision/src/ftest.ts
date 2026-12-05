/**
 * M13 periodic function tests, on-screen and app-based (ADR-0016). Styled on the Box and Block Test and the Nine-Hole Peg
 * Test, but they are *proxies* for tracking change over time, never the clinical tests and never comparable to their
 * norms:
 * - "Blocks": move as many blocks as possible over the divider in 60 s (lift over the wall, drop in the other box);
 * - "Pegs": put 9 pegs into 9 holes as fast as possible (max 120 s).
 * Input is a cursor with a grip: the hand tracker (pinch = thumb and index tips together, cursor between them), or touch
 * / mouse (pointer down = grip). The input kind is recorded with the result, because the two are not interchangeable.
 * Pure and seeded; coordinates are normalised to the board (0..1 both ways, y down).
 */
import { dist, type P2 } from "./geometry";
import { HAND } from "./types";

export interface Cursor { x: number; y: number; grip: boolean }
export type FtInput = "hand" | "touch";

/** Pinch with hysteresis, normalised by palm size so it works at any distance from the camera. */
export function pinchClosed(hand: readonly P2[] | null, wasClosed: boolean, close = 0.35, open = 0.55): boolean {
  if (!hand) return false;
  const palm = dist(hand[HAND.WRIST]!, hand[HAND.MIDDLE_MCP]!) + 1e-9;
  const d = dist(hand[HAND.THUMB_TIP]!, hand[HAND.INDEX_TIP]!) / palm;
  return wasClosed ? d < open : d < close;
}

/**
 * Board position of the grip point (between thumb and index tips) in the selfie view; the camera's central area maps to
 * the whole board so small movements reach the edges (same idea as the hand pointer).
 */
export function handCursorPoint(hand: readonly P2[], area = { x0: 0.12, x1: 0.88, y0: 0.12, y1: 0.88 }): { x: number; y: number } {
  const t = hand[HAND.THUMB_TIP]!, i = hand[HAND.INDEX_TIP]!;
  const gx = 1 - (t[0] + i[0]) / 2, gy = (t[1] + i[1]) / 2; // mirrored like the picture
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return { x: clamp((gx - area.x0) / (area.x1 - area.x0)), y: clamp((gy - area.y0) / (area.y1 - area.y0)) };
}

export interface FtItem { id: number; x: number; y: number; done: boolean }
export interface FtState {
  items: FtItem[]; holding: number | null; count: number; elapsedMs: number; leftMs: number; finished: boolean;
  event: "grab" | "drop" | "moved" | "placed" | null;
  /** Holes (pegs only). */
  holes?: { x: number; y: number; filled: boolean }[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const GRAB_R = 0.07;

export interface BoxBlocksOptions { from: "left" | "right"; n?: number; durationMs?: number; seed?: number }
/** Blocks: lift over the wall (cursor above the wall top while crossing the middle), drop in the other box. */
export class BoxBlocks {
  static readonly WALL_TOP = 0.42;
  readonly n: number; readonly durationMs: number;
  private items: FtItem[];
  private holding: number | null = null;
  private crossedHigh = false;
  private t0 = NaN;
  private count = 0;
  private wasGrip = false;
  constructor(readonly o: BoxBlocksOptions) {
    this.n = o.n ?? 24; this.durationMs = o.durationMs ?? 60_000;
    const r = rng(o.seed ?? 1);
    const x0 = o.from === "left" ? 0.06 : 0.56;
    this.items = Array.from({ length: this.n }, (_, id) => ({ id, x: x0 + 0.04 + r() * 0.3, y: 0.55 + r() * 0.35, done: false }));
  }
  private inTarget(x: number, y: number) { return (this.o.from === "left" ? x > 0.54 : x < 0.46) && y > BoxBlocks.WALL_TOP; }
  push(c: Cursor | null, tMs: number): FtState {
    if (!Number.isFinite(this.t0)) this.t0 = tMs;
    const elapsed = tMs - this.t0, left = Math.max(0, this.durationMs - elapsed);
    let event: FtState["event"] = null;
    if (left > 0 && c) {
      if (c.grip && !this.wasGrip && this.holding === null) {
        const near = this.items.filter((b) => !b.done).map((b) => ({ b, d: dist([b.x, b.y], [c.x, c.y]) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < GRAB_R) { this.holding = near.b.id; this.crossedHigh = false; event = "grab"; }
      }
      if (this.holding !== null) {
        const b = this.items[this.holding]!;
        b.x = c.x; b.y = c.y;
        if (Math.abs(c.x - 0.5) < 0.06 && c.y < BoxBlocks.WALL_TOP) this.crossedHigh = true;
        // Crossing the wall low knocks against it: the block stays on its own side.
        if (Math.abs(c.x - 0.5) < 0.02 && c.y >= BoxBlocks.WALL_TOP && !this.crossedHigh) b.x = this.o.from === "left" ? 0.47 : 0.53;
        if (!c.grip) {
          if (this.inTarget(b.x, b.y) && this.crossedHigh) { b.done = true; this.count++; event = "moved"; }
          else event = "drop";
          this.holding = null;
        }
      }
      this.wasGrip = c.grip;
    }
    return { items: this.items.map((b) => ({ ...b })), holding: this.holding, count: this.count, elapsedMs: elapsed, leftMs: left, finished: left <= 0, event };
  }
  result() { return { blocks: this.count, durationMs: this.durationMs, perMinute: Math.round((this.count * 60_000) / this.durationMs * 10) / 10 }; }
}

export interface PegBoardOptions { from: "left" | "right"; n?: number; maxMs?: number }
/** Pegs: move each peg from the tray to an empty hole (drop within reach of a hole). Time to fill all holes. */
export class PegBoard {
  readonly n: number; readonly maxMs: number;
  private items: FtItem[];
  private holes: { x: number; y: number; filled: boolean }[];
  private holding: number | null = null;
  private t0 = NaN;
  private placed = 0;
  private doneAt = NaN;
  private wasGrip = false;
  constructor(readonly o: PegBoardOptions) {
    this.n = o.n ?? 9; this.maxMs = o.maxMs ?? 120_000;
    const tray = o.from === "left" ? 0.15 : 0.85, board = o.from === "left" ? 0.68 : 0.32;
    this.items = Array.from({ length: this.n }, (_, id) => ({ id, x: tray + ((id % 3) - 1) * 0.08, y: 0.35 + Math.floor(id / 3) * 0.17, done: false }));
    const side = Math.ceil(Math.sqrt(this.n));
    this.holes = Array.from({ length: this.n }, (_, k) => ({ x: board + ((k % side) - (side - 1) / 2) * 0.12, y: 0.35 + Math.floor(k / side) * 0.17, filled: false }));
  }
  push(c: Cursor | null, tMs: number): FtState {
    if (!Number.isFinite(this.t0)) this.t0 = tMs;
    const finished = this.placed >= this.n || tMs - this.t0 >= this.maxMs;
    const elapsed = Number.isFinite(this.doneAt) ? this.doneAt - this.t0 : Math.min(tMs - this.t0, this.maxMs);
    let event: FtState["event"] = null;
    if (!finished && c) {
      if (c.grip && !this.wasGrip && this.holding === null) {
        const near = this.items.filter((p) => !p.done).map((p) => ({ p, d: dist([p.x, p.y], [c.x, c.y]) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < GRAB_R) { this.holding = near.p.id; event = "grab"; }
      }
      if (this.holding !== null) {
        const p = this.items[this.holding]!;
        p.x = c.x; p.y = c.y;
        if (!c.grip) {
          const hole = this.holes.filter((h) => !h.filled).map((h) => ({ h, d: dist([h.x, h.y], [p.x, p.y]) })).sort((a, b) => a.d - b.d)[0];
          if (hole && hole.d < GRAB_R) {
            hole.h.filled = true; p.x = hole.h.x; p.y = hole.h.y; p.done = true; this.placed++; event = "placed";
            if (this.placed >= this.n) this.doneAt = tMs;
          } else event = "drop";
          this.holding = null;
        }
      }
      this.wasGrip = c.grip;
    }
    return {
      items: this.items.map((p) => ({ ...p })), holes: this.holes.map((h) => ({ ...h })), holding: this.holding, count: this.placed,
      elapsedMs: elapsed, leftMs: Math.max(0, this.maxMs - (tMs - this.t0)), finished: finished || this.placed >= this.n, event,
    };
  }
  result() { return { placed: this.placed, n: this.n, timeMs: Number.isFinite(this.doneAt) ? this.doneAt - this.t0 : NaN, complete: this.placed >= this.n }; }
}

export const FUNCTION_TESTS = [
  { id: "ft_blocks", version: 1, kind: "blocks" as const, durationMs: 60_000 },
  { id: "ft_pegs", version: 1, kind: "pegs" as const, durationMs: 120_000 },
] as const;
/** Weekly schedule: a test is due when the last one is at least this old. */
export const FT_INTERVAL_DAYS = 7;
export function testDue(lastIso: string | null, now = new Date()): boolean {
  if (!lastIso) return true;
  return now.getTime() - new Date(lastIso).getTime() >= FT_INTERVAL_DAYS * 86_400_000 - 3_600_000;
}
