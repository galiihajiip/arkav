import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CompensationMonitor, torsoPoints, type P2 } from "../src";

const fx = JSON.parse(readFileSync(new URL("./fixtures/comp_parity.json", import.meta.url), "utf8")) as {
  cases: { trial: string; base_frames: number; fps: number; points: number[][]; cues: boolean[][]; thr: Record<string, number> }[];
};

describe("compensation monitor: parity with the Python benchmark (TRSP)", () => {
  it.each(fx.cases.map((c) => [c.trial, c] as const))("%s gives identical cues frame by frame", (_, c) => {
    const m = new CompensationMonitor({ enabled: ["lean", "hiking", "rotation"] });
    for (const p of c.points.slice(0, c.base_frames)) m.addBaseline([p[0]!, p[1]!], [p[2]!, p[3]!], [p[4]!, p[5]!]);
    expect(m.finishBaseline()).toBe(true);
    for (const k of ["lean", "hiking", "rotation"] as const) expect(m.thresholds![k]).toBeCloseTo(c.thr[k]!, 9);
    const got = c.points.map((p, i) => {
      const f = m.push([p[0]!, p[1]!], [p[2]!, p[3]!], [p[4]!, p[5]!], (i * 1000) / c.fps).flags;
      return [f.lean, f.hiking, f.rotation];
    });
    expect(got).toEqual(c.cues);
  });
  it("the fixture exercises every cue type at least once", () => {
    for (let k = 0; k < 3; k++) expect(fx.cases.some((c) => c.cues.some((x) => x[k]))).toBe(true);
  });
});

describe("compensation monitor", () => {
  const still = (): [P2, P2, P2] => [[0.4, 0.5], [0.6, 0.5], [0.5, 0.3]];
  it("is off for rotation by default and needs the cue to persist (dwell)", () => {
    const m = new CompensationMonitor();
    for (let i = 0; i < 10; i++) m.addBaseline(...still());
    m.finishBaseline();
    // Leaning toward the camera: shoulders look 20% wider.
    expect(m.push([0.38, 0.5], [0.62, 0.5], [0.5, 0.3], 0).flags.lean).toBe(false);
    expect(m.push([0.38, 0.5], [0.62, 0.5], [0.5, 0.3], 500).flags.lean).toBe(true);
    // Turning away: width shrinks, but rotation is not enabled from the front.
    expect(m.push([0.45, 0.5], [0.55, 0.5], [0.5, 0.3], 1000).flags.rotation).toBe(false);
    expect(m.push([0.45, 0.5], [0.55, 0.5], [0.5, 0.3], 2000).flags.rotation).toBe(false);
    // A shrug: right shoulder rises toward the head.
    m.push(...still(), 3000);
    m.push([0.4, 0.5], [0.6, 0.45], [0.5, 0.3], 3100);
    expect(m.push([0.4, 0.5], [0.6, 0.45], [0.5, 0.3], 3600).flags.hiking).toBe(true);
  });
  it("needs a baseline and visible torso points", () => {
    const m = new CompensationMonitor();
    expect(m.finishBaseline()).toBe(false);
    expect(torsoPoints({ tMs: 0, pose: null, hands: [null, null] }).l.every(Number.isNaN)).toBe(true);
  });
});
