/** M13: phone-as-sensor angles and rep counting; on-screen function tests (blocks, pegs) and pinch detection. */
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  angleDiff, BoxBlocks, FUNCTION_TESTS, handCursorPoint, MOTION_MOVES, MotionReps, PegBoard, pinchClosed, testDue, tiltFromGravity,
  type Cursor, type P2,
} from "../src";

describe("phone as a motion sensor", () => {
  it("tilt from gravity: flat 0°, upright 90°, roll wraps safely", () => {
    expect(tiltFromGravity({ x: 0, y: 0, z: 9.81 }, "pitch")).toBeCloseTo(0, 5);
    expect(tiltFromGravity({ x: 0, y: 9.81, z: 0 }, "pitch")).toBeCloseTo(90, 5);
    expect(tiltFromGravity({ x: 9.81, y: 0, z: 0 }, "roll")).toBeCloseTo(90, 5);
    expect(angleDiff(170, -170)).toBeCloseTo(-20, 5);
    expect(Number.isNaN(tiltFromGravity({ x: 0, y: 0, z: 0 }, "pitch"))).toBe(true);
  });
  it("counts elbow bends from a strapped phone and estimates the range", () => {
    const m = new MotionReps(MOTION_MOVES[0]!);
    for (let i = 0; i < 20; i++) m.addRest(5 + (i % 2) * 0.5);
    expect(m.finishRest()).toBe(true);
    let t = 0, last = null as ReturnType<MotionReps["push"]> | null;
    const bend = (peak: number) => { for (let k = 0; k <= 60; k++, t += 33) last = m.push(5 + peak * Math.sin((Math.PI * k) / 60), t); for (let k = 0; k < 15; k++, t += 33) last = m.push(5, t); };
    bend(80); bend(75); bend(25); bend(85);
    expect(last!.reps).toBe(3); // the 25° attempt is a partial, not a repetition
    expect(last!.romDeg).toBeGreaterThan(75);
    expect(last!.romDeg).toBeLessThanOrEqual(85);
  });
});

/** A synthetic hand at (x, y) image coordinates, thumb and index tips `gap` apart (palm size 0.1). */
const hand = (x: number, y: number, gap: number): P2[] => {
  const h = Array.from({ length: 21 }, () => [x, y + 0.05] as P2);
  h[0] = [x, y + 0.1]; h[9] = [x, y]; h[4] = [x - gap / 2, y - 0.05]; h[8] = [x + gap / 2, y - 0.05];
  return h;
};

describe("function tests", () => {
  it("pinch with hysteresis, normalised by palm size", () => {
    expect(pinchClosed(hand(0.5, 0.5, 0.02), false)).toBe(true);
    expect(pinchClosed(hand(0.5, 0.5, 0.045), true)).toBe(true);  // still closed inside the hysteresis band
    expect(pinchClosed(hand(0.5, 0.5, 0.045), false)).toBe(false);
    expect(pinchClosed(null, true)).toBe(false);
    const c = handCursorPoint(hand(0.3, 0.5, 0.02));
    expect(c.x).toBeGreaterThan(0.5); // selfie view: the image's left is the screen's right
  });
  it("blocks: a block lifted over the wall and dropped in the other box counts; one pushed through low does not", () => {
    const g = new BoxBlocks({ from: "left", n: 4, durationMs: 60_000, seed: 3 });
    let t = 0;
    const s0 = g.push(null, t);
    const b = s0.items[0]!;
    const path = (pts: Cursor[]) => { let s = s0; for (const c of pts) { t += 50; s = g.push(c, t); } return s; };
    // over the wall
    let s = path([{ x: b.x, y: b.y, grip: false }, { x: b.x, y: b.y, grip: true }, { x: 0.4, y: 0.3, grip: true }, { x: 0.5, y: 0.3, grip: true }, { x: 0.7, y: 0.6, grip: true }, { x: 0.7, y: 0.6, grip: false }]);
    expect(s.count).toBe(1);
    expect(s.event).toBe("moved");
    // through the wall, low: stays on its side
    const b2 = s.items.find((x) => !x.done)!;
    s = path([{ x: b2.x, y: b2.y, grip: false }, { x: b2.x, y: b2.y, grip: true }, { x: 0.5, y: 0.7, grip: true }, { x: 0.7, y: 0.7, grip: true }, { x: 0.7, y: 0.7, grip: false }]);
    expect(s.count).toBe(1);
    s = g.push(null, 61_000);
    expect(s.finished).toBe(true);
    expect(g.result()).toMatchObject({ blocks: 1, perMinute: 1 });
  });
  it("pegs: fill every hole; time stops at the last peg", () => {
    const g = new PegBoard({ from: "right", n: 4 });
    let t = 0, s = g.push(null, t);
    for (let k = 0; k < 4; k++) {
      const p = s.items.find((x) => !x.done)!, h = s.holes!.find((x) => !x.filled)!;
      for (const c of [{ x: p.x, y: p.y, grip: false }, { x: p.x, y: p.y, grip: true }, { x: (p.x + h.x) / 2, y: 0.3, grip: true }, { x: h.x, y: h.y, grip: true }, { x: h.x, y: h.y, grip: false }]) { t += 100; s = g.push(c, t); }
    }
    expect(s.count).toBe(4);
    expect(s.finished).toBe(true);
    expect(g.result()).toMatchObject({ placed: 4, complete: true, timeMs: 2000 });
  });
  it("weekly schedule", () => {
    expect(testDue(null)).toBe(true);
    expect(testDue(new Date(Date.now() - 2 * 86_400_000).toISOString())).toBe(false);
    expect(testDue(new Date(Date.now() - 7 * 86_400_000).toISOString())).toBe(true);
  });
  it("tool definitions are versioned (snapshot)", () => {
    const file = new URL("./fixtures/tools.snapshot.json", import.meta.url);
    const now = JSON.stringify({ motion: MOTION_MOVES, functionTests: FUNCTION_TESTS }, null, 1) + "\n";
    if (process.env.REGAIN_UPDATE_SNAPSHOT === "1") writeFileSync(file, now);
    expect(readFileSync(file, "utf8")).toBe(now);
  });
});
