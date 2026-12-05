import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  aotTrajectory, compareBestWindow, compareTrajectories, dtwDistance, extent, handOf, midlineX, MIRROR_MOVES, mirrorLayout, mirrorMove,
  mirrorSignal, MirrorSession, SeamTracker, type Frame, type P2,
} from "../src";

const pose = (pts: Record<number, [number, number]>): Frame["pose"] => {
  const out: Frame["pose"] = [];
  for (const [k, [x, y]] of Object.entries(pts)) out[Number(k)] = { x, y, visibility: 0.9 };
  return out;
};
const hand = (wx: number, wy: number, open: number): P2[] => {
  // Wrist at (wx, wy); middle MCP 0.05 above; fingertips `open` palm lengths above the wrist.
  const pts: P2[] = Array.from({ length: 21 }, () => [wx, wy] as P2);
  pts[9] = [wx, wy - 0.05];
  for (const t of [8, 12, 16, 20]) pts[t] = [wx, wy - 0.05 * open];
  pts[4] = [wx - 0.03, wy - 0.03];
  return pts;
};

describe("mirror geometry", () => {
  it("puts the seam on the person's midline in the selfie view and keeps the healthy half", () => {
    // 1280x720 video in a 1280x720 box (no crop). Shoulders at image x 0.35 and 0.55 → midline 0.45 → display 704 px.
    const f: Frame = { tMs: 0, pose: pose({ 11: [0.55, 0.4], 12: [0.35, 0.4] }), hands: [null, null] };
    const x = midlineX(f, "upper_body");
    expect(x).toBeCloseTo(0.45);
    const L = mirrorLayout({ vw: 1280, vh: 720, W: 1280, H: 720, seamImageX: x, affected: "left" });
    expect(L.seam).toBeCloseTo(704);
    expect(L.keep).toBe("right"); // affected left → healthy right, shown on the right of a selfie view
    expect(L.shift).toBeCloseTo(2 * 704 - 1280);
    expect(mirrorLayout({ vw: 1280, vh: 720, W: 1280, H: 720, seamImageX: x, affected: "right" }).keep).toBe("left");
  });
  it("accounts for object-fit cover cropping (portrait phone showing a landscape camera)", () => {
    const L = mirrorLayout({ vw: 1280, vh: 720, W: 400, H: 800, seamImageX: 0.5, affected: "left" });
    expect(L.dh).toBeCloseTo(800);
    expect(L.seam).toBeCloseTo(200); // centre stays centre
    const off = mirrorLayout({ vw: 1280, vh: 720, W: 400, H: 800, seamImageX: 0.45, affected: "left" });
    expect(off.seam).toBeGreaterThan(200); // image left of centre → display right of centre (mirrored)
  });
  it("clamps an off-screen seam and falls back to the centre when the midline is lost", () => {
    expect(mirrorLayout({ vw: 100, vh: 100, W: 100, H: 100, seamImageX: 0.99, affected: "left" }).seam).toBeCloseTo(15);
    const s = new SeamTracker(0.5);
    expect(s.update(NaN)).toBe(0.5);
    expect(s.update(0.4)).toBe(0.4);
    expect(s.update(0.6)).toBeCloseTo(0.5);
    expect(s.update(NaN)).toBeCloseTo(0.5); // holds the last value
    s.nudge(0.1);
    expect(s.value).toBeCloseTo(0.6);
    expect(s.update(0.5)).toBeCloseTo(0.6); // the manual offset survives tracking updates
    s.nudge(0.5);
    expect(s.value).toBe(0.85);
  });
  it("uses the point between the two wrists for close-up hand moves, and never mixes up hands", () => {
    const f: Frame = { tMs: 0, pose: null, hands: [hand(0.3, 0.7, 2), hand(0.7, 0.7, 1)], handedness: ["Right", "Left"] };
    expect(midlineX(f, "close_up")).toBeCloseTo(0.5);
    expect(handOf(f, "left")![0]![0]).toBeCloseTo(0.7);
    const m = mirrorMove("mirror_open_hand")!;
    expect(mirrorSignal(m, f, "right")).toBeGreaterThan(mirrorSignal(m, f, "left"));
    const oneHand: Frame = { tMs: 0, pose: null, hands: [hand(0.3, 0.7, 2), null], handedness: ["Right", null] };
    expect(mirrorSignal(m, oneHand, "left")).toBeNaN(); // the missing hand is not replaced by the other one
    expect(midlineX(oneHand, "close_up")).toBeNaN();
  });
});

describe("arm elevation when the hips are hidden (seated at a table)", () => {
  it("falls back to the vertical: arm down ≈ 0°, horizontal ≈ 90°", () => {
    const m = mirrorMove("mirror_arm_raise")!;
    const down: Frame = { tMs: 0, pose: pose({ 11: [0.6, 0.4], 12: [0.4, 0.4], 13: [0.62, 0.55], 14: [0.25, 0.4] }), hands: [null, null] };
    expect(mirrorSignal(m, down, "left")).toBeLessThan(15);
    expect(mirrorSignal(m, down, "right")).toBeCloseTo(90, 0);
    const withHips: Frame = { ...down, pose: pose({ 11: [0.6, 0.4], 12: [0.4, 0.4], 13: [0.62, 0.55], 14: [0.25, 0.4], 23: [0.6, 0.8], 24: [0.4, 0.8] }) };
    expect(mirrorSignal(m, withHips, "right")).toBeCloseTo(90, 0); // the hip line is used when visible
  });
});

describe("mirror session", () => {
  const move = { id: "t", version: 1, framing: "close_up" as const, signal: "hand_openness" as const, paceSec: 2, reps: 3, sets: 2, restSec: 4, ownReps: 2 };
  it("runs mirrored sets, a rest, a short pause, the own turn, then done, with the right cues", () => {
    const s = new MirrorSession(move);
    expect(s.durationMs).toBe((2 * 3 * 2 + 4 + 2 + 2 * 2) * 1000);
    const seen: string[] = [];
    let beats = 0;
    for (let t = 0; t <= s.durationMs + 100; t += 50) {
      const k = s.tick(1000 + t);
      if (!seen.length || seen[seen.length - 1] !== k.phase) seen.push(k.phase);
      beats += k.cues.filter((c) => c === "beat").length;
      if (t === 6000) expect(k).toMatchObject({ phase: "rest", restLeftSec: 4 });
      if (t === 3000) expect(k).toMatchObject({ phase: "mirror", rep: 1 });
      expect(k.beat).toBeGreaterThanOrEqual(0); expect(k.beat).toBeLessThan(1);
    }
    expect(seen).toEqual(["mirror", "rest", "mirror", "rest", "own", "done"]);
    expect(beats).toBe(2 + 2 + 1); // beats after the first in each segment
  });
  it("measures the healthy side in the mirror sets and the affected side's best effort in the own turn", () => {
    const s = new MirrorSession(move);
    for (let t = 0; t <= s.durationMs; t += 50) {
      const k = s.tick(t);
      const wave = Math.sin(2 * Math.PI * k.beat); // one out-and-back per beat
      // healthy moves 1.0..2.0 except in the last mirror beat (does nothing); affected moves a third as far
      const still = k.phase === "mirror" && k.set === 1 && k.rep === 2;
      s.observe(k, still ? 1 : 1.5 + 0.5 * wave, k.phase === "own" && t % 1000 < 500 ? NaN : 1.2 + (0.5 / 3) * wave);
    }
    const r = s.result();
    expect(r.setsDone).toBe(2);
    expect(r.beats).toBe(6);
    expect(r.beatsFollowed).toBe(5);
    expect(r.healthyRange).toBeGreaterThan(0.9);
    expect(r.ownVsHealthy).toBeGreaterThan(0.25);
    expect(r.ownVsHealthy).toBeLessThan(0.4);
    expect(r.affectedSeenShare).toBeCloseTo(0.5, 1);
  });
  it("stopping early freezes the clock and keeps what was done", () => {
    const s = new MirrorSession(move);
    s.tick(0);
    s.observe(s.tick(500), 1, NaN);
    s.observe(s.tick(1500), 2, NaN);
    s.stop(1600);
    expect(s.tick(99_000).phase).toBe("mirror");
    expect(s.result()).toMatchObject({ beats: 1, healthyRange: 1 });
  });
  it("definitions: every move uses a known framing and matches the snapshot (catalog contract)", () => {
    for (const m of MIRROR_MOVES) expect(["upper_body", "close_up"]).toContain(m.framing);
    const file = new URL("./fixtures/mirror_moves.snapshot.json", import.meta.url);
    const now = JSON.stringify(MIRROR_MOVES, null, 1) + "\n";
    if (process.env.REGAIN_UPDATE_SNAPSHOT === "1") writeFileSync(file, now);
    expect(readFileSync(file, "utf8")).toBe(now);
  });
});

describe("action observation: trajectory comparison", () => {
  const curve = (n: number, amp: number, phase = 0) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [amp * Math.sin(Math.PI * t + phase), amp * 0.5 * Math.sin(2 * Math.PI * t)];
  });
  it("DTW is zero on identical input and tolerant of a slower attempt", () => {
    // Both start from rest (as real recordings do); the attempt is twice as slow with longer pauses.
    const a = aotTrajectory([...Array(8).fill([0, 0]), ...curve(60, 1), ...Array(8).fill([0, 0])])!;
    expect(dtwDistance(a, a)).toBe(0);
    const slow = aotTrajectory([...Array(30).fill([0, 0]), ...curve(120, 1), ...Array(25).fill([0, 0])])!;
    expect(dtwDistance(a, slow)).toBeLessThan(0.08);
  });
  it("scores the same shape high even when smaller, reports the size separately, and a different movement lower", () => {
    const ex = aotTrajectory(curve(60, 1))!;
    const same = compareTrajectories(ex, aotTrajectory(curve(80, 0.5))!, "hand");
    expect(same.similarity).toBeGreaterThan(0.85);
    expect(same.extentRatio).toBeCloseTo(0.5, 1);
    const other = compareTrajectories(ex, aotTrajectory(curve(60, 1).map(([x, y]) => [-y!, x!]))!, "hand");
    expect(other.similarity).toBeLessThan(same.similarity - 0.3);
  });
  it("reports no movement instead of a similarity when the attempt barely moved", () => {
    const ex = aotTrajectory(curve(60, 1))!;
    const tiny = aotTrajectory(curve(60, 0.05))!;
    expect(compareTrajectories(ex, tiny, "hand")).toMatchObject({ similarity: 0 });
    expect(extent(tiny)).toBeLessThan(0.15);
  });
  it("finds the movement inside a longer recording (late start, a repeat, a partial try)", () => {
    const rest = (n: number) => Array.from({ length: n }, () => [0, 0]);
    const ex = aotTrajectory([...rest(8), ...curve(60, 1), ...rest(8)])!;
    // 15 fps: 2 s rest, the movement (4 s), 1 s rest, the movement again, then a half movement.
    const series = [...rest(30), ...curve(60, 0.8), ...rest(15), ...curve(60, 0.9), ...curve(30, 0.4)];
    const rows = series.map((f, i) => ({ tMs: (i * 1000) / 15, f }));
    const whole = compareTrajectories(ex, aotTrajectory(series)!, "hand");
    const best = compareBestWindow(ex, (76 * 1000) / 15, rows, "hand");
    expect(best.similarity).toBeGreaterThan(0.9);
    expect(best.similarity).toBeGreaterThan(whole.similarity);
    expect(best.extentRatio).toBeGreaterThan(0.7);
    expect(compareBestWindow(ex, 5000, rows.slice(0, 2), "hand").similarity).toBe(0);
  });
  it("refuses series with mostly missing frames", () => {
    expect(aotTrajectory(Array.from({ length: 20 }, (_, i) => (i < 12 ? [NaN, NaN] : [i, i])))).toBeNull();
  });
});
