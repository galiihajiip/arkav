import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canPlace, dailyRound, DAILY_TASKS, GAMES, halfOf, INKS, levelOf, PICTURES, patternRound, rng, scoreDaily, scorePattern,
  scoreSearch, scoreSequence, scoreStroop, searchRound, sequenceRound, sideSummary, startStair, stepStair, stroopBlock,
} from "../src";

describe("staircase", () => {
  it("moves up after two passes, down after two fails, and stays inside 1..5", () => {
    let s = startStair(1);
    s = stepStair(s, true); expect(s.level).toBe(1);
    s = stepStair(s, true); expect(s.level).toBe(2);
    s = stepStair(s, false); expect(s.level).toBe(2); // one slip is forgiven
    s = stepStair(s, true); s = stepStair(s, false); expect(s.level).toBe(2);
    s = stepStair(s, false); expect(s.level).toBe(1);
    s = stepStair(s, false); s = stepStair(s, false); expect(s.level).toBe(1);
    let t = startStair(5);
    t = stepStair(stepStair(t, true), true); expect(t.level).toBe(5);
    expect(startStair(9).level).toBe(5);
    expect(startStair(NaN).level).toBe(1);
    expect(t.history).toHaveLength(2);
  });
});

describe("grid halves", () => {
  it("splits columns into left/right with an odd centre column belonging to neither", () => {
    expect([0, 1, 2, 3].map((c) => halfOf(c, 4))).toEqual(["left", "left", "right", "right"]);
    expect([0, 1, 2, 3, 4].map((c) => halfOf(c, 5))).toEqual(["left", "left", "centre", "right", "right"]);
    expect(halfOf(7, 5)).toBe("centre"); // row 1, column 2
  });
});

describe("narrow screens", () => {
  it("turns a grid on its side when its columns do not fit, keeping halves balanced", () => {
    const r = searchRound(rng(2), 5, 0, 5);
    expect([r.cols, r.rows]).toEqual([5, 8]);
    const l = r.targets.filter((c) => halfOf(c, r.cols) === "left").length, rt = r.targets.filter((c) => halfOf(c, r.cols) === "right").length;
    expect(l).toBe(4); expect(rt).toBe(4);
    expect(patternRound(rng(2), 1, 0, 5)).toMatchObject({ cols: 3, rows: 3 });
  });
});

describe("pattern memory", () => {
  it("lights the level's count, balanced between halves, reproducibly", () => {
    for (let level = 1; level <= 5; level++) {
      const L = levelOf("cog_pattern_memory", level);
      const a = patternRound(rng(7), level, 0), b = patternRound(rng(7), level, 0);
      expect(a).toEqual(b);
      expect(new Set(a.lit).size).toBe(L.lit);
      const l = a.lit.filter((c) => halfOf(c, a.cols) === "left").length, r = a.lit.filter((c) => halfOf(c, a.cols) === "right").length;
      expect(l + r).toBe(L.lit);
      expect(Math.abs(l - r)).toBeLessThanOrEqual(1);
    }
  });
  it("scores hits, false taps, misses per side; repeat taps count once; one wrong tap still passes", () => {
    const round = { cols: 4, rows: 3, lit: [0, 5, 3, 10], showMs: 3000 }; // 0,5 left; 3,10 right
    const all = scorePattern(round, [{ cell: 0, tMs: 1000 }, { cell: 0, tMs: 1100 }, { cell: 7, tMs: 1500 }, { cell: 5, tMs: 2000 }, { cell: 3, tMs: 2500 }, { cell: 10, tMs: 3500 }], 0, 2);
    expect(all).toMatchObject({ pass: 1, hits: 4, false_taps: 1, misses: 0, left_misses: 0, right_misses: 0, left_targets: 2, right_targets: 2 });
    expect(all.rt_ms).toBe(1000); // gaps between hits 1000, 1000, 500, 1000
  });
  it("logs left misses separately from right misses", () => {
    const round = { cols: 4, rows: 3, lit: [0, 5, 3, 10], showMs: 3000 };
    const s = scorePattern(round, [{ cell: 3, tMs: 900 }, { cell: 10, tMs: 1800 }], 0, 1);
    expect(s).toMatchObject({ pass: 0, misses: 2, left_misses: 2, right_misses: 0 });
  });
});

describe("visual search", () => {
  it("places the target only at target cells, with pop-out distractors at easy and look-alikes at hard", () => {
    const easy = searchRound(rng(3), 1, 0);
    const tcat = PICTURES.find((p) => p.key === easy.target)!.cat;
    expect(easy.cells.filter((c) => c === easy.target)).toHaveLength(levelOf("cog_visual_search", 1).targets);
    for (const [i, k] of easy.cells.entries()) {
      if (easy.targets.includes(i)) continue;
      expect(PICTURES.find((p) => p.key === k)!.cat).not.toBe(tcat);
    }
    const hard = searchRound(rng(3), 4, 1);
    const tc = PICTURES.find((p) => p.key === hard.target)!.cat;
    for (const [i, k] of hard.cells.entries()) if (!hard.targets.includes(i)) expect(PICTURES.find((p) => p.key === k)!.cat).toBe(tc);
  });
  it("records where the search started (first_x) and the side of the misses", () => {
    const round = { cols: 4, rows: 3, target: "cat", cells: [], targets: [0, 4, 3, 7] };
    const s = scoreSearch(round, [{ cell: 3, tMs: 1000 }, { cell: 7, tMs: 2000 }, { cell: 2, tMs: 2500 }], 0, 1);
    expect(s).toMatchObject({ hits: 2, false_taps: 1, misses: 2, left_misses: 2, right_misses: 0, first_x: 0.88, pass: 0 });
  });
});

describe("sequence memory", () => {
  it("never repeats an item back to back and uses only the offered choices", () => {
    for (let seed = 0; seed < 20; seed++) {
      const r = sequenceRound(rng(seed), 5);
      expect(r.items).toHaveLength(6);
      for (let i = 1; i < r.items.length; i++) expect(r.items[i]).not.toBe(r.items[i - 1]);
      for (const k of r.items) expect(r.choices).toContain(k);
    }
  });
  it("scores items in the right position and the correct prefix (span)", () => {
    const round = { items: ["cat", "dog", "bus"], choices: [], showMs: 1000 };
    expect(scoreSequence(round, [{ key: "cat", tMs: 1 }, { key: "dog", tMs: 2 }, { key: "bus", tMs: 3 }], 0, 2)).toMatchObject({ pass: 1, span: 3, errors: 0 });
    expect(scoreSequence(round, [{ key: "cat", tMs: 1 }, { key: "bus", tMs: 2 }, { key: "bus", tMs: 3 }], 0, 2)).toMatchObject({ pass: 0, span: 1, in_order: 2, errors: 1 });
  });
});

describe("daily-task sequencing", () => {
  it("lists every task in a valid order (prerequisites come earlier)", () => {
    for (const t of DAILY_TASKS) {
      const seen = new Set<string>();
      for (const s of t.steps) { for (const a of s.after) expect(seen.has(a)).toBe(true); seen.add(s.key); }
      expect(t.steps.length).toBeGreaterThanOrEqual(5);
    }
  });
  it("accepts any order that respects prerequisites; flags early steps and cards from another task", () => {
    const round = dailyRound(rng(1), 5, 0, ["get_dressed"]);
    expect(round.steps.map((s) => s.key)).toEqual(["shirt", "trousers", "socks", "shoes", "lock"]);
    expect(round.cards).toHaveLength(7);
    expect(canPlace(round, [], "socks")).toBe("ok");
    expect(canPlace(round, [], "shoes")).toBe("early");
    expect(canPlace(round, ["socks"], "shoes")).toBe("early"); // trousers too
    expect(canPlace(round, ["socks", "trousers"], "shoes")).toBe("ok");
    expect(canPlace(round, [], "x_tv")).toBe("not_in_task");
    const taps = ["socks", "trousers", "x_tv", "shirt", "shoes", "lock"].map((key, i) => ({ key, tMs: (i + 1) * 1000 }));
    expect(scoreDaily(round, taps, 0, 5)).toMatchObject({ pass: 1, errors: 0, distractor_taps: 1, steps: 5 });
    const wrong = ["lock", "shoes", "socks", "trousers", "shirt", "shoes", "lock"].map((key, i) => ({ key, tMs: i }));
    expect(scoreDaily(round, wrong, 0, 5)).toMatchObject({ pass: 0, errors: 2 });
  });
  it("drops prerequisites that are not in a shortened round", () => {
    const round = dailyRound(rng(1), 1, 0, ["take_medicine"]);
    expect(round.steps.map((s) => s.key)).toEqual(["wash", "read", "water"]);
    expect(round.steps.every((s) => s.after.every((a) => round.steps.some((x) => x.key === a)))).toBe(true);
  });
});

describe("Stroop", () => {
  it("builds blocks with the level's share of incongruent trials and uses only the level's colours", () => {
    const b = stroopBlock(rng(5), 3);
    expect(b).toHaveLength(10);
    expect(b.filter((t) => !t.congruent)).toHaveLength(5);
    for (const t of b) { expect(t.congruent).toBe(t.word === t.ink); expect(INKS.slice(0, 4).map((i) => i.key)).toContain(t.ink); }
    expect(new Set(stroopBlock(rng(5), 1).map((t) => t.ink)).has("yellow")).toBe(false);
  });
  it("scores accuracy and the interference effect from correct answers only", () => {
    const trials = [
      { word: "red", ink: "red", congruent: true }, { word: "blue", ink: "blue", congruent: true },
      { word: "red", ink: "blue", congruent: false }, { word: "blue", ink: "red", congruent: false },
    ];
    const s = scoreStroop(trials, [{ key: "red", rtMs: 800 }, { key: "blue", rtMs: 1000 }, { key: "blue", rtMs: 1500 }, { key: "blue", rtMs: 400 }], 2);
    expect(s).toMatchObject({ accuracy: 0.75, pass: 0, rt_congruent_ms: 900, rt_incongruent_ms: 1500, interference_ms: 600 });
  });
});

describe("left/right summary", () => {
  it("flags a side only with enough targets and a clear gap", () => {
    const r = (lm: number, rm: number) => ({ left_targets: 4, right_targets: 4, left_misses: lm, right_misses: rm });
    expect(sideSummary([r(2, 0)]).side).toBeNull(); // too few targets
    expect(sideSummary([r(2, 0), r(2, 0)])).toMatchObject({ side: "left", left_miss_rate: 0.5, right_miss_rate: 0, asymmetry: 0.5 });
    expect(sideSummary([r(0, 3), r(0, 2)]).side).toBe("right");
    expect(sideSummary([r(1, 0), r(1, 1)]).side).toBeNull();
  });
});

describe("definitions snapshot (catalog contract)", () => {
  it("matches the committed snapshot; a change needs a new version", () => {
    const file = join(__dirname, "fixtures/cognition_games.snapshot.json");
    const now = JSON.stringify(Object.values(GAMES), null, 1) + "\n";
    if (process.env.REGAIN_UPDATE_SNAPSHOT) writeFileSync(file, now);
    expect(now).toBe(readFileSync(file, "utf8"));
  });
});
