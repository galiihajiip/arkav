import { describe, expect, it } from "vitest";
import { ARM_DRIFT, ArmDriftTracker, BEFAST_FACE, combineItem, judgeFaceSmile, POSE, type Frame, type PosePoint } from "../src";

/** A frontal pose: shoulders 0.2 apart at y 0.4; wrist heights in shoulder widths below the shoulder line. */
function frame(t: number, l: number | null, r: number | null, vis = 0.9): Frame {
  const pose: (PosePoint | undefined)[] = [];
  pose[POSE.L_SHOULDER] = { x: 0.6, y: 0.4, visibility: vis };
  pose[POSE.R_SHOULDER] = { x: 0.4, y: 0.4, visibility: vis };
  if (l !== null) pose[POSE.L_WRIST] = { x: 0.62, y: 0.4 + l * 0.2, visibility: vis };
  if (r !== null) pose[POSE.R_WRIST] = { x: 0.38, y: 0.4 + r * 0.2, visibility: vis };
  return { tMs: t, pose, hands: [null, null] };
}
function run(fn: (t: number) => [number | null, number | null], until = 15_000, step = 50) {
  const a = new ArmDriftTracker();
  for (let t = 0; t <= until && a.state().phase !== "done"; t += step) { const [l, r] = fn(t); a.push(frame(t, l, r)); }
  return a.result();
}

describe("BE-FAST arm drift", () => {
  it("both arms held level: not seen (never 'normal')", () => {
    const r = run(() => [0.05, 0.08]);
    expect(r.result).toBe("not_seen");
    expect(Math.abs(r.drop!.left)).toBeLessThan(0.05);
  });
  it("one arm drifts down during the hold: concerning on that side", () => {
    // Raised at t≈0; left wrist sinks 0.5 shoulder widths over the 10 s hold.
    const r = run((t) => [0.05 + Math.max(0, (t - 1000) / ARM_DRIFT.holdMs) * 0.5, 0.05]);
    expect(r).toMatchObject({ result: "concerning", side: "left", reason: "drift" });
  });
  it("one arm never comes up: concerning (not raised)", () => {
    const r = run(() => [1.5, 0.05]);
    expect(r).toMatchObject({ result: "concerning", side: "left", reason: "not_raised" });
  });
  it("nobody in view: not measured", () => {
    expect(run(() => [null, null]).result).toBe("not_measured");
  });
  it("stopped early (person left during the hold): not measured", () => {
    const a = new ArmDriftTracker();
    for (let t = 0; t < 3000; t += 50) a.push(frame(t, 0, 0));
    expect(a.result().result).toBe("not_measured");
  });
  it("small jitter does not trigger", () => {
    const r = run((t) => [0.05 + 0.03 * Math.sin(t / 90), 0.05 + 0.03 * Math.cos(t / 70)]);
    expect(r.result).toBe("not_seen");
  });
});

describe("BE-FAST face (one smile)", () => {
  it("absolute trigger without a baseline (BM-BEFAST-FACE p95)", () => {
    expect(judgeFaceSmile({ mouth_v: BEFAST_FACE.mouthV + 0.02, bs_frown: 0 }).result).toBe("concerning");
    expect(judgeFaceSmile({ mouth_v: 0.03, bs_frown: BEFAST_FACE.bsFrown + 0.01 }).result).toBe("concerning");
    expect(judgeFaceSmile({ mouth_v: 0.03, bs_frown: 0.005 })).toMatchObject({ result: "not_seen", basis: "absolute" });
  });
  it("personal baseline decides when present", () => {
    const base = { smile: [{ mouth_v: 0.10, bs_frown: 0.02 }, { mouth_v: 0.105, bs_frown: 0.02 }, { mouth_v: 0.098, bs_frown: 0.02 }] };
    // Same as usual for this person (already above the absolute trigger): not seen.
    expect(judgeFaceSmile({ mouth_v: 0.101, bs_frown: 0.02 }, base)).toMatchObject({ result: "not_seen", basis: "baseline" });
    // Much more asymmetric than usual: concerning.
    expect(judgeFaceSmile({ mouth_v: 0.16, bs_frown: 0.02 }, base).result).toBe("concerning");
  });
  it("no face measured", () => {
    expect(judgeFaceSmile(null).result).toBe("not_measured");
  });
});

describe("combining automation with what the person knows", () => {
  it("escalates by default and asks when needed", () => {
    expect(combineItem("concerning", false, null)).toBe("concerning");
    expect(combineItem("concerning", true, null)).toBe("ask");
    expect(combineItem("concerning", true, "no")).toBe("not_seen");
    expect(combineItem("concerning", true, "unsure")).toBe("concerning");
    expect(combineItem("not_measured", false, null)).toBe("ask");
    expect(combineItem("not_measured", false, "yes")).toBe("concerning");
    expect(combineItem("not_seen", false, null)).toBe("not_seen");
  });
});
