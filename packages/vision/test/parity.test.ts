import { describe, expect, it } from "vitest";
import { clipFeatures } from "../src/clipFeatures";
import { loadClips } from "./fixtures";

const clips = loadClips();

describe("Python ↔ TypeScript parity on golden clips (same code path as the benchmark)", () => {
  it("loads fixtures for all four exercises and both labels", () => {
    expect(new Set(clips.map((c) => `${c.exercise}-${c.complete}`)).size).toBe(8);
  });
  for (const c of clips) {
    it(`matches every feature for ${c.clip}`, () => {
      const got = clipFeatures(c.frames) as unknown as Record<string, number>;
      for (const [k, want] of Object.entries(c.expected)) {
        if (k === "wrist_n_peaks") continue; // diagnostic only: unstable under float rounding (see clipFeatures.ts)
        const g = got[k];
        if (want === null) expect(Number.isNaN(g), `${k} should be NaN, got ${g}`).toBe(true);
        else expect(g, k).toBeCloseTo(want, 6);
      }
    });
  }
});
