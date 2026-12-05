/**
 * Round generators and scorers for the cognition games. Pure and seeded (rng.ts) so tests and E2E are reproducible.
 *
 * Neglect logging: grid targets are split evenly between the left and right halves of the board (as the player sees it;
 * a centre column of an odd grid belongs to neither), so misses per side can be compared. Left-sided neglect after a
 * right-hemisphere stroke shows up as more left misses and as starting the search on the right (`first_x`), the marks
 * used by cancellation tests. The app reports these to the therapist as observations, never as a diagnosis.
 */
import { DAILY_DISTRACTORS, DAILY_TASKS, INKS, PICTURES, type DailyStep, type Picture } from "./content";
import { levelOf } from "./games";
import { randInt, sample, shuffle, type Rng } from "./rng";

export type Half = "left" | "right" | "centre";
export const halfOf = (cell: number, cols: number): Half => {
  const c = cell % cols;
  if (cols % 2 === 1 && c === (cols - 1) / 2) return "centre";
  return c < cols / 2 ? "left" : "right";
};
/** Column centre as a fraction of the board width (0 = left edge). */
export const colX = (cell: number, cols: number) => ((cell % cols) + 0.5) / cols;

/** Pick k cells split evenly between the halves (the odd one alternates via `extraLeft`), never in a centre column. */
function balancedCells(r: Rng, cols: number, rows: number, k: number, extraLeft: boolean): number[] {
  const all = Array.from({ length: cols * rows }, (_, i) => i);
  const left = all.filter((i) => halfOf(i, cols) === "left"), right = all.filter((i) => halfOf(i, cols) === "right");
  const kl = Math.floor(k / 2) + (k % 2 === 1 && extraLeft ? 1 : 0);
  return shuffle(r, [...sample(r, left, kl), ...sample(r, right, k - kl)]);
}

export interface Tap { cell: number; tMs: number }
export interface SideCounts { left_targets: number; right_targets: number; left_misses: number; right_misses: number }

function sideCounts(targets: number[], found: Set<number>, cols: number): SideCounts {
  const c = { left_targets: 0, right_targets: 0, left_misses: 0, right_misses: 0 };
  for (const t of targets) {
    const h = halfOf(t, cols);
    if (h === "centre") continue;
    c[`${h}_targets`]++;
    if (!found.has(t)) c[`${h}_misses`]++;
  }
  return c;
}
const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y), m = a.length >> 1;
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
};
/** Median time between successive correct responses (first one from `startMs`). */
const rtOf = (startMs: number, times: number[]) => Math.round(median(times.map((t, i) => t - (i ? times[i - 1]! : startMs))));

// ---------------------------------------------------------------- pattern memory
export interface PatternRound { cols: number; rows: number; lit: number[]; showMs: number }
/**
 * Board shape for the screen: when the level's columns do not fit (`maxCols`, from the board width and the 56 px
 * minimum target), the grid turns on its side (columns ↔ rows), keeping the number of cells.
 */
export function fitGrid(cols: number, rows: number, maxCols = Infinity) {
  return cols > maxCols && rows < cols ? { cols: rows, rows: cols } : { cols, rows };
}

export function patternRound(r: Rng, level: number, n: number, maxCols = Infinity): PatternRound {
  const L = levelOf("cog_pattern_memory", level);
  const g = fitGrid(L.cols, L.rows, maxCols);
  return { ...g, lit: balancedCells(r, g.cols, g.rows, L.lit, n % 2 === 0), showMs: L.showMs };
}
export function scorePattern(round: PatternRound, taps: Tap[], startMs: number, level: number) {
  const lit = new Set(round.lit), found = new Set<number>(), hitTimes: number[] = [];
  let falseTaps = 0;
  for (const t of taps) {
    if (found.has(t.cell)) continue;
    if (lit.has(t.cell)) { found.add(t.cell); hitTimes.push(t.tMs); } else falseTaps++;
  }
  const misses = round.lit.length - found.size;
  return {
    level, pass: misses === 0 && falseTaps <= 1 ? 1 : 0, hits: found.size, false_taps: falseTaps, misses,
    rt_ms: rtOf(startMs, hitTimes), ...sideCounts(round.lit, found, round.cols),
  };
}

// ---------------------------------------------------------------- visual search
export interface SearchRound { cols: number; rows: number; target: string; cells: string[]; targets: number[] }
export function searchRound(r: Rng, level: number, n: number, maxCols = Infinity): SearchRound {
  const L = { ...levelOf("cog_visual_search", level), ...fitGrid(levelOf("cog_visual_search", level).cols, levelOf("cog_visual_search", level).rows, maxCols) };
  const target = PICTURES[randInt(r, PICTURES.length)]!;
  // Easy: distractors from other categories (pop-out). Hard: the same category (look-alike search).
  const pool = PICTURES.filter((p: Picture) => p.key !== target.key && (L.similar ? p.cat === target.cat : p.cat !== target.cat));
  const targets = balancedCells(r, L.cols, L.rows, L.targets, n % 2 === 0);
  const cells = Array.from({ length: L.cols * L.rows }, () => pool[randInt(r, pool.length)]!.key);
  for (const t of targets) cells[t] = target.key;
  return { cols: L.cols, rows: L.rows, target: target.key, cells, targets };
}
export function scoreSearch(round: SearchRound, taps: Tap[], startMs: number, level: number) {
  const want = new Set(round.targets), found = new Set<number>(), hitTimes: number[] = [];
  let falseTaps = 0;
  for (const t of taps) {
    if (found.has(t.cell)) continue;
    if (want.has(t.cell)) { found.add(t.cell); hitTimes.push(t.tMs); } else falseTaps++;
  }
  const misses = round.targets.length - found.size;
  return {
    level, pass: misses === 0 && falseTaps <= 1 ? 1 : 0, hits: found.size, false_taps: falseTaps, misses,
    rt_ms: rtOf(startMs, hitTimes), first_x: taps.length ? Math.round(colX(taps[0]!.cell, round.cols) * 100) / 100 : NaN,
    ...sideCounts(round.targets, found, round.cols),
  };
}

// ---------------------------------------------------------------- sequence memory
export interface SequenceRound { items: string[]; choices: string[]; showMs: number }
export function sequenceRound(r: Rng, level: number): SequenceRound {
  const L = levelOf("cog_sequence_memory", level);
  const choices = sample(r, PICTURES, L.choices).map((p) => p.key);
  // Items may not repeat back to back (a repeated flash is hard to see as two).
  const items: string[] = [];
  while (items.length < L.span) {
    const k = choices[randInt(r, choices.length)]!;
    if (k !== items[items.length - 1]) items.push(k);
  }
  return { items, choices, showMs: L.showMs };
}
export function scoreSequence(round: SequenceRound, taps: { key: string; tMs: number }[], startMs: number, level: number) {
  let inOrder = 0, prefix = 0, broken = false;
  round.items.forEach((k, i) => {
    const ok = taps[i]?.key === k;
    if (ok) inOrder++;
    if (ok && !broken) prefix++; else broken = true;
  });
  return {
    level, pass: inOrder === round.items.length ? 1 : 0, span: prefix, in_order: inOrder,
    errors: round.items.length - inOrder, rt_ms: rtOf(startMs, taps.map((t) => t.tMs)),
  };
}

// ---------------------------------------------------------------- daily-task sequencing
export interface DailyRound { task: string; steps: DailyStep[]; cards: DailyStep[] }
export function dailyRound(r: Rng, level: number, n: number, taskOrder?: string[]): DailyRound {
  const L = levelOf("cog_daily_sequence", level);
  const ids = taskOrder ?? shuffle(r, DAILY_TASKS.map((t) => t.id));
  const task = DAILY_TASKS.find((t) => t.id === ids[n % ids.length])!;
  // The listed order is a valid order, so a prefix keeps every prerequisite inside the round.
  const steps = task.steps.slice(0, Math.min(L.steps, task.steps.length)).map((st, _i, all) => ({
    ...st, after: st.after.filter((a) => all.some((x) => x.key === a)),
  }));
  const cards = shuffle(r, [...steps, ...sample(r, DAILY_DISTRACTORS, L.distractors)]);
  return { task: task.id, steps, cards };
}
/** Is `key` a correct next card given the cards already placed? */
export function canPlace(round: DailyRound, placed: string[], key: string): "ok" | "early" | "not_in_task" | "done" {
  const step = round.steps.find((s) => s.key === key);
  if (!step) return "not_in_task";
  if (placed.includes(key)) return "done";
  return step.after.every((a) => placed.includes(a)) ? "ok" : "early";
}
export function scoreDaily(round: DailyRound, taps: { key: string; tMs: number }[], startMs: number, level: number) {
  const placed: string[] = [], okTimes: number[] = [];
  let errors = 0, distractorTaps = 0;
  for (const t of taps) {
    const v = canPlace(round, placed, t.key);
    if (v === "ok") { placed.push(t.key); okTimes.push(t.tMs); } else if (v === "not_in_task") distractorTaps++; else if (v === "early") errors++;
  }
  const complete = placed.length === round.steps.length;
  return {
    level, pass: complete && errors + distractorTaps <= 1 ? 1 : 0, steps: round.steps.length, errors,
    distractor_taps: distractorTaps, rt_ms: rtOf(startMs, okTimes),
  };
}

// ---------------------------------------------------------------- Stroop (optional, harder)
export interface StroopTrial { word: string; ink: string; congruent: boolean }
export function stroopBlock(r: Rng, level: number): StroopTrial[] {
  const L = levelOf("cog_stroop", level);
  const inks = INKS.slice(0, L.colours).map((i) => i.key);
  const nInc = Math.round(L.trials * L.incongruent);
  const kinds = shuffle(r, [...Array(nInc).fill(false), ...Array(L.trials - nInc).fill(true)] as boolean[]);
  return kinds.map((congruent) => {
    const ink = inks[randInt(r, inks.length)]!;
    const others = inks.filter((k) => k !== ink);
    return { ink, word: congruent ? ink : others[randInt(r, others.length)]!, congruent };
  });
}
export function scoreStroop(trials: StroopTrial[], answers: { key: string; rtMs: number }[], level: number) {
  const ok = trials.map((t, i) => answers[i]?.key === t.ink);
  const rts = (pred: (t: StroopTrial) => boolean) => answers.filter((_a, i) => ok[i] && pred(trials[i]!)).map((a) => a.rtMs);
  const correct = ok.filter(Boolean).length;
  const accuracy = trials.length ? correct / trials.length : 0;
  const rc = median(rts((t) => t.congruent)), ri = median(rts((t) => !t.congruent));
  return {
    level, pass: accuracy >= 0.8 ? 1 : 0, accuracy: Math.round(accuracy * 100) / 100,
    rt_ms: Math.round(median(rts(() => true))), rt_congruent_ms: Math.round(rc), rt_incongruent_ms: Math.round(ri),
    interference_ms: Number.isFinite(ri - rc) ? Math.round(ri - rc) : NaN,
  };
}
