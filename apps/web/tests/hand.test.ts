import type { Frame, P2 } from "@regain/vision";
import { beforeEach, describe, expect, it } from "vitest";
import { loadCalibration, loadReference, meanFive, otherSide, referenceCalibration, saveCalibration, saveReference } from "../src/hand/handStore";
import { repFeatures, summarise } from "../src/hand/summary";
import { TraceRecorder } from "../src/hand/trace";

const hand = (x = 0.5): P2[] => Array.from({ length: 21 }, (_, i) => [x + i * 0.001, 0.5 + i * 0.002] as P2);
const frame = (t: number, h: P2[] | null): Frame => ({ tMs: t, pose: null, hands: [h, null], handedness: [h ? "Right" : null, null] });

describe("landmark trace for replay", () => {
  it("downsamples to 10 fps, quantises to integers ×1000, keeps empty frames and caps the length", () => {
    const tr = new TraceRecorder("right", "hand", 10, 5);
    for (let i = 0; i < 60; i++) tr.push(frame(1000 + i * 33, i % 7 === 3 ? null : hand()));
    const r = tr.result()!;
    expect(r.frames.length).toBe(5);
    expect(r.frames[0]![0]).toBe(0);
    expect(r.frames[1]![0]! - r.frames[0]![0]!).toBeGreaterThanOrEqual(95);
    expect(r.frames[0]!.length).toBe(43);
    expect(r.frames[0]![1]).toBe(500);
    expect(r.frames.every((f) => f.every(Number.isInteger))).toBe(true);
  });
  it("arm layout keeps 9 pose points (nose, shoulders, elbows, wrists, hips) and skips frames without a full body", () => {
    const tr = new TraceRecorder("left", "arm");
    const pose = Array.from({ length: 33 }, (_, i) => ({ x: 0.3 + i * 0.01, y: 0.4, visibility: 0.9 }));
    tr.push({ tMs: 0, pose, hands: [null, null] });
    tr.push({ tMs: 100, pose: null, hands: [null, null] });
    const r = tr.result()!;
    expect(r.layout).toBe("arm");
    expect(r.frames[0]!.length).toBe(19);
    expect(r.frames[0]![1]).toBe(300); // nose x
    expect(r.frames[0]![3]).toBe(410); // left shoulder x (pose 11)
    expect(r.frames[1]).toEqual([100]);
  });
  it("returns nothing when no hand was ever seen", () => {
    const tr = new TraceRecorder("left");
    for (let i = 0; i < 10; i++) tr.push(frame(i * 100, null));
    expect(tr.result()).toBeNull();
  });
});

describe("summary for patient and therapist", () => {
  const m = (rom: number, ldlj: number, tremor: number, holdMs = 500) => ({ rom, holdMs, durationMs: 2000, peakSpeed: 1.2, ldlj, tremor, romRaw: NaN });
  it("words for the patient, numbers for the therapist, NaN never sent", () => {
    const s = summarise([
      { outcome: "rep", endMs: 1000, metrics: m(1, -6.5, 0.01) },
      { outcome: "rep", endMs: 2000, metrics: m(0.9, -7.5, 0.02) },
      { outcome: "partial", endMs: 3000, metrics: m(0.5, -12, 0.1) },
    ], "open_hand");
    expect([s.reps, s.partials, s.smooth, s.steady]).toEqual([2, 1, "smooth", "steady"]);
    expect(s.rom).toBeCloseTo(0.95, 5);
    const f = repFeatures(m(0.91234, NaN, 0.012345), 3);
    expect(f).toEqual({ rom: 0.912, hold_ms: 500, duration_ms: 2000, peak_speed: 1.2, tremor: 0.0123, touched_finger: 3 });
  });
  it("finger tapping: rate and regularity from rep times", () => {
    const s = summarise([0, 500, 1000, 1500].map((t) => ({ outcome: "rep" as const, endMs: t, metrics: null })), "finger_tapping");
    expect(s.tapRate).toBeCloseTo(2, 5);
    expect(s.tapCv).toBeCloseTo(0, 5);
  });
});

describe("hand data on the device", () => {
  beforeEach(() => localStorage.clear());
  it("stores the healthy-hand reference per healthy side and the calibration per exercise/side", () => {
    const ref = { extension: [0.9, 0.95, 0.97, 0.96, 0.9] as [number, number, number, number, number], takes: 3, side: "left" as const, recordedAt: "2026-12-05T08:00:00Z" };
    saveReference(ref);
    expect(loadReference("left")).toEqual(ref);
    expect(loadReference("right")).toBeNull();
    expect(otherSide("right")).toBe("left");
    saveCalibration("open_hand", "right", { rest: 0.4, target: 1.6 });
    expect(loadCalibration("open_hand", "right")).toEqual({ rest: 0.4, target: 1.6 });
    const c = referenceCalibration(ref);
    expect(c).toMatchObject({ kind: "healthy_ref", side: "left", values: { ext_thumb: 0.9, ext_pinky: 0.9 } });
    expect(meanFive([[1, 1, NaN, 0, 0], [0, 1, NaN, 1, 0]])).toEqual([0.5, 1, NaN, 0.5, 0]);
  });
});
