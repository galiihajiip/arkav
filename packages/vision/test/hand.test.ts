import { describe, expect, it } from "vitest";
import {
  BloomGame, CatchGame, fingerCurls, fingerMatch, fingerSpread, LevelAdapter, nearestTouch, overallMatch,
  pinchCloseness, ReferenceRecorder, repMetrics, smoothnessWord, tapRhythm, thumbGap, tremorWord, type Five, type P2,
} from "../src";

/**
 * Synthetic 2D hand (wrist at bottom, fingers up). `curl[f]` 0..1 bends finger f by up to its full bend, spread
 * fans the fingers, `pinchTo` moves the thumb tip onto a fingertip.
 */
function hand(curl: Five = [0, 0, 0, 0, 0], spread = 0.1, pinchTo: 1 | 2 | 3 | 4 | null = null, at: P2 = [0.5, 0.8], scale = 0.1): P2[] {
  const pts: P2[] = new Array(21);
  const W: P2 = at;
  pts[0] = W;
  const full = [70, 220, 220, 220, 200];
  const bases: [number, number][] = [[-0.45, -0.25], [-0.25, -1], [0, -1], [0.22, -0.97], [0.42, -0.88]];
  const segs = [[0.45, 0.35, 0.3, 0.25], [1, 0.45, 0.28, 0.22], [1, 0.5, 0.3, 0.24], [0.97, 0.46, 0.28, 0.22], [0.9, 0.36, 0.22, 0.2]];
  for (let f = 0; f < 5; f++) {
    const fan = (f - 2) * spread;
    let dir = Math.atan2(bases[f]![1], bases[f]![0]) + fan;
    let p: P2 = W;
    const bendPerJoint = ((curl[f]! * full[f]!) / (f === 0 ? 2 : 3)) * (Math.PI / 180);
    for (let j = 0; j < 4; j++) {
      if (j >= (f === 0 ? 2 : 1)) dir += (f === 0 ? 1 : -1) * bendPerJoint * (f === 0 ? 1 : 1);
      const len = segs[f]![j]! * scale;
      p = [p[0] + Math.cos(dir) * len, p[1] + Math.sin(dir) * len];
      pts[f * 4 + 1 + j] = p;
    }
  }
  if (pinchTo) pts[4] = [pts[pinchTo * 4 + 4]![0] + 0.002, pts[pinchTo * 4 + 4]![1]];
  return pts;
}

describe("hand geometry", () => {
  it("measures finger curl from joint angles, scale-free", () => {
    const open = fingerCurls(hand());
    const fist = fingerCurls(hand([0.9, 0.9, 0.9, 0.9, 0.9]));
    for (let f = 1; f < 5; f++) { expect(open[f]).toBeLessThan(0.1); expect(fist[f]).toBeGreaterThan(0.7); }
    const small = fingerCurls(hand([0.5, 0.5, 0.5, 0.5, 0.5], 0.1, null, [0.3, 0.5], 0.04));
    const big = fingerCurls(hand([0.5, 0.5, 0.5, 0.5, 0.5], 0.1, null, [0.5, 0.8], 0.15));
    small.forEach((v, i) => expect(v).toBeCloseTo(big[i]!, 3));
  });
  it("spread grows with abduction; pinch and opposition find the touched finger", () => {
    expect(fingerSpread(hand(undefined, 0.25))).toBeGreaterThan(fingerSpread(hand(undefined, 0.02)));
    expect(pinchCloseness(hand(undefined, 0.1, 1))).toBeGreaterThan(0.9);
    expect(pinchCloseness(hand())).toBeLessThan(0.6);
    expect(nearestTouch(hand(undefined, 0.1, 3)).finger).toBe(3);
    expect(thumbGap(hand(undefined, 0.1, 2), 2)).toBeLessThan(0.05);
    expect(Number.isNaN(fingerSpread(null))).toBe(true);
  });
});

describe("healthy-hand reference", () => {
  it("averages takes and gives per-finger match, clamped to 0..1", () => {
    const rec = new ReferenceRecorder();
    for (let take = 0; take < 3; take++) {
      for (let i = 0; i < 12; i++) rec.push(hand([0.2, 0.05, 0.05, 0.05, 0.1]));
      expect(rec.endTake()).toBe(true);
    }
    expect(rec.endTake()).toBe(false); // empty take refused
    const ref = rec.result()!;
    expect(ref.takes).toBe(3);
    const affected = fingerCurls(hand([0.6, 0.5, 0.5, 0.7, 0.9])).map((c) => 1 - c) as Five;
    const m = fingerMatch(affected, ref);
    m.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
    expect(m[1]).toBeGreaterThan(m[4]!); // the pinky is more curled than the index
    expect(overallMatch(m)).toBeGreaterThan(0);
    expect(overallMatch(fingerMatch(ref.extension, ref))).toBeCloseTo(1, 5);
  });
});

describe("rep metrics", () => {
  const rep = (noise = 0, periodMs = 2000, fps = 30) => Array.from({ length: Math.round((periodMs * fps) / 1000) }, (_, i) => {
    const t = (i * 1000) / fps;
    const smooth = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / periodMs);
    return { t, smooth, raw: smooth + noise * Math.sin(i * 2.5) };
  });
  it("reports ROM, hold, duration and speed of a smooth repetition", () => {
    const m = repMetrics(rep(), 0.8);
    expect(m.rom).toBeCloseTo(1, 2);
    expect(m.holdMs).toBeGreaterThan(400);
    expect(m.durationMs).toBeGreaterThan(1900);
    expect(m.peakSpeed).toBeGreaterThan(1);
    expect(m.tremor).toBeLessThan(0.001);
    expect(smoothnessWord(m.ldlj)).toBe("smooth");
  });
  it("tremor estimate rises with high-frequency shaking; a jerky movement has lower LDLJ", () => {
    expect(repMetrics(rep(0.1), 0.8).tremor).toBeGreaterThan(0.05);
    expect(tremorWord(repMetrics(rep(0.1), 0.8).tremor)).toBe("some");
    const jerky = rep().map((x, i) => ({ ...x, smooth: x.smooth + (i % 6 < 3 ? 0.04 : -0.04) }));
    expect(repMetrics(jerky, 0.8).ldlj).toBeLessThan(repMetrics(rep(), 0.8).ldlj);
    expect(smoothnessWord(repMetrics(jerky, 0.8).ldlj)).toBe("jerky");
  });
  it("finger tapping rhythm: rate and regularity", () => {
    const steady = tapRhythm([0, 400, 800, 1200, 1600]);
    expect(steady.rate).toBeCloseTo(2.5, 5);
    expect(steady.cv).toBeCloseTo(0, 5);
    expect(tapRhythm([0, 300, 900, 1000, 1700]).cv).toBeGreaterThan(0.3);
  });
});

describe("games", () => {
  it("adapts the level up after successes and down after misses", () => {
    const a = new LevelAdapter(1);
    for (let i = 0; i < 4; i++) expect(a.record(true).changed).toBeNull();
    expect(a.record(true)).toEqual({ level: 2, changed: "up" });
    for (let i = 0; i < 4; i++) a.record(false);
    expect(a.record(false)).toEqual({ level: 1, changed: "down" });
    expect(new LevelAdapter(1).level).toBe(1);
  });
  it("bloom: open past the target and hold to bloom; closing early is a gentle miss", () => {
    const g = new BloomGame(1);
    let t = 0;
    const feed = (p: number, ms: number) => { let s; for (let i = 0; i < ms / 33; i++) s = g.push(p, (t += 33)); return s!; };
    feed(0.1, 300);
    expect(feed(0.7, 600).event === "bloomed" || g.push(0.7, (t += 33)).bloomed === 1).toBe(true);
    feed(0.1, 300);
    feed(0.45, 300);
    const miss = feed(0.1, 100);
    expect(miss.rounds).toBe(2);
    expect(miss.bloomed).toBe(1);
  });
  it("catch: reach, pinch to grab, carry, open over the flower to release (reach–grasp–release)", () => {
    const g = new CatchGame(1, 7, "right");
    let t = 0;
    let s = g.push(null, 0, t);
    const target = s.target, drop = s.drop;
    for (let i = 0; i < 20; i++) s = g.push(target, 0.1, (t += 33));
    for (let i = 0; i < 5; i++) s = g.push(target, 0.9, (t += 33));
    expect(s.phase).toBe("carry");
    for (let i = 0; i < 30; i++) s = g.push(drop, 0.9, (t += 33));
    expect(Math.hypot(s.target[0] - drop[0], s.target[1] - drop[1])).toBeLessThan(0.05);
    let released = false;
    for (let i = 0; i < 5; i++) { s = g.push(drop, 0.1, (t += 33)); released ||= s.event === "released"; }
    expect(released).toBe(true);
    expect(s.caught).toBe(1);
  });
  it("catch: letting go away from the flower sends the butterfly home without ending the round", () => {
    const g = new CatchGame(1, 3, "left");
    let t = 0;
    let s = g.push(null, 0, t);
    const home = s.target;
    for (let i = 0; i < 10; i++) s = g.push(home, 0.9, (t += 33));
    for (let i = 0; i < 10; i++) s = g.push([0.5, 0.05], 0.9, (t += 33));
    let dropped = false;
    for (let i = 0; i < 5; i++) { s = g.push([0.5, 0.05], 0.1, (t += 33)); dropped ||= s.event === "dropped"; }
    expect(dropped).toBe(true);
    expect(s.phase).toBe("reach");
    expect(s.target).toEqual(home);
    expect(s.caught).toBe(0);
  });
  it("pinch hysteresis: a trembling pinch around the threshold does not flicker", () => {
    const g = new CatchGame(2, 1);
    let t = 0;
    const states = [0.72, 0.6, 0.68, 0.5, 0.66, 0.55].map((c) => g.push([0.5, 0.5], c, (t += 33)).grabbing);
    expect(states).toEqual([true, true, true, true, true, true]);
    expect(g.push([0.5, 0.5], 0.4, (t += 33)).grabbing).toBe(false);
  });
});
