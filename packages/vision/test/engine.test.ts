import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  calibrateFromSamples, checkQuality, ExerciseRunner, exerciseById, EXERCISES, OneEuro, PersonalModel, RepCounter,
  signal, type Frame,
} from "../src";
import { loadClips } from "./fixtures";

const sine = (reps: number, periodMs: number, fps = 30, amp = 1) =>
  Array.from({ length: Math.round((reps * periodMs * fps) / 1000) }, (_, i) => {
    const t = (i * 1000) / fps;
    return { t, v: amp * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / periodMs)) };
  });

describe("OneEuro", () => {
  it("smooths jitter on a still signal and passes NaN gaps through", () => {
    const f = new OneEuro(1, 0.02);
    const out = Array.from({ length: 60 }, (_, i) => f.filter(0.5 + (i % 2 ? 0.02 : -0.02), i * 33));
    const tail = out.slice(30);
    expect(Math.max(...tail) - Math.min(...tail)).toBeLessThan(0.02);
    expect(Number.isNaN(f.filter(NaN, 3000))).toBe(true);
    expect(f.filter(0.9, 3033)).toBe(0.9); // restarts after a gap instead of dragging old state
  });
});

describe("RepCounter", () => {
  it("counts clean repetitions", () => {
    const rc = new RepCounter();
    sine(5, 3000).forEach(({ t, v }) => rc.push(v, t));
    expect(rc.count).toBe(5);
  });
  it("does not double count jitter around the target threshold", () => {
    const rc = new RepCounter();
    sine(3, 3000).forEach(({ t, v }) => rc.push(Math.min(1, v + 0.06 * Math.sin(t / 15)), t));
    expect(rc.count).toBeGreaterThanOrEqual(2);
    expect(rc.count).toBeLessThanOrEqual(3);
  });
  it("reports attempts that never reach the target as partial, not reps", () => {
    const rc = new RepCounter();
    sine(3, 3000, 30, 0.6).forEach(({ t, v }) => rc.push(v, t));
    expect(rc.count).toBe(0);
    expect(rc.partials).toBeGreaterThanOrEqual(2);
  });
  it("aborts an attempt after a tracking gap instead of inventing a rep", () => {
    const rc = new RepCounter();
    const events = [];
    for (let t = 0; t <= 1500; t += 33) events.push(rc.push(Math.min(1, t / 1000), t));
    for (let t = 1533; t <= 3000; t += 33) events.push(rc.push(NaN, t));
    for (let t = 3033; t <= 4500; t += 33) events.push(rc.push(0, t));
    expect(events.some((e) => e?.type === "aborted")).toBe(true);
    expect(rc.count).toBe(0);
  });
});

describe("PersonalModel ↔ scikit-learn parity", () => {
  const ref = JSON.parse(readFileSync(new URL("./fixtures/sklearn_logreg.json", import.meta.url), "utf8")) as {
    features: string[]; cases: { exercise: number; X: (number | null)[][]; y: number[]; p: number[] }[];
  };
  for (const c of ref.cases) {
    it(`matches sklearn probabilities (exercise ${c.exercise})`, () => {
      const X = c.X.map((r) => r.map((v) => (v === null ? NaN : v)));
      const m = PersonalModel.fit(ref.features, X, c.y);
      X.forEach((x, i) => expect(m.probability(x)).toBeCloseTo(c.p[i]!, 4));
      const round = PersonalModel.fromJSON(JSON.parse(JSON.stringify(m.toJSON())));
      expect(round.probability(X[0]!)).toBeCloseTo(m.probability(X[0]!), 12);
    });
  }
  it("refuses to train without both classes", () => {
    expect(() => PersonalModel.fit(["a"], [[1], [2], [3]], [1, 1, 1])).toThrow();
  });
  it("abstains near 0.5", () => {
    const m = PersonalModel.fromJSON({ features: ["a"], median: [0], mean: [0], std: [1], w: [0.1], b: 0, abstain: 0.15, n: [2, 2] });
    expect(m.verdict([0]).kind).toBe("abstain");
    expect(m.verdict([50]).kind).toBe("score");
  });
});

describe("Quality gate", () => {
  const empty: Frame = { tMs: 0, pose: null, hands: [null, null] };
  it("asks for the hand or body instead of scoring", () => {
    expect(checkQuality(empty, "close_up", true, [], "right").issue).toBe("no_hand");
    expect(checkQuality(empty, "upper_body", false, [12, 14, 16], "right").issue).toBe("no_body");
  });
  it("flags a hand touching the frame edge", () => {
    const hand = Array.from({ length: 21 }, (_, i) => [i === 8 ? 0.995 : 0.5, 0.5] as const);
    expect(checkQuality({ tMs: 0, pose: null, hands: [hand, null] }, "close_up", true, [], "right").issue).toBe("out_of_frame");
  });
});

describe("Exercise definitions", () => {
  it("every exercise has ID and EN text, a signal, and sane thresholds", () => {
    for (const e of EXERCISES) {
      for (const l of [e.title, e.instruction, e.safety, ...Object.values(e.cues)]) {
        expect(l.id.length).toBeGreaterThan(2);
        expect(l.en.length).toBeGreaterThan(2);
      }
      expect(Object.keys(e.signals).length).toBeGreaterThan(0);
      expect(e.rep.exit).toBeLessThan(e.rep.enter);
      expect(e.rep.start).toBeLessThan(e.rep.enter);
    }
  });
});

describe("Golden: live runner on real exercise clips (close-up mode)", () => {
  const clips = loadClips().filter((c) => c.exercise === 4);
  const def = exerciseById("open_hand")!;
  const openness = (frames: Frame[]) => frames.map((f) => signal("hand_openness", f, "right"));
  it("a target calibrated from a complete repetition is reached by complete clips more than by incomplete ones", () => {
    const results = clips.map((c) => {
      const cal = calibrateFromSamples(openness(clips.find((k) => k.complete && k.clip.slice(0, 2) === c.clip.slice(0, 2))?.frames ?? c.frames), 1);
      const runner = new ExerciseRunner(def, { side: "right", framing: "close_up", calibration: cal });
      let maxProgress = 0;
      for (const f of c.frames) { const s = runner.push(f); if (Number.isFinite(s.progress)) maxProgress = Math.max(maxProgress, s.progress); }
      return { complete: c.complete, maxProgress };
    });
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const comp = mean(results.filter((r) => r.complete).map((r) => r.maxProgress));
    const inc = mean(results.filter((r) => !r.complete).map((r) => r.maxProgress));
    expect(comp).toBeGreaterThan(inc);
  });
});
