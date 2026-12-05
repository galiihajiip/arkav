/**
 * Session-level left/right summary from per-round side counts (pattern memory and visual search). A side "stands out"
 * when it has at least `minTargets` targets and its miss rate exceeds the other side's by `minGap` (absolute). This is
 * an observation for the therapist and a cue to use the scanning anchor (the coloured edge line), not a test result.
 */
export interface SideRound { left_targets: number; right_targets: number; left_misses: number; right_misses: number }
export interface SideSummary {
  left_targets: number; right_targets: number; left_miss_rate: number; right_miss_rate: number;
  /** left miss rate minus right miss rate: > 0 more misses on the left. */
  asymmetry: number;
  side: "left" | "right" | null;
}

export function sideSummary(rounds: SideRound[], minTargets = 6, minGap = 0.3): SideSummary {
  const sum = (k: keyof SideRound) => rounds.reduce((s, r) => s + (r[k] ?? 0), 0);
  const lt = sum("left_targets"), rt = sum("right_targets");
  const lr = lt ? sum("left_misses") / lt : NaN, rr = rt ? sum("right_misses") / rt : NaN;
  const asym = Number.isFinite(lr) && Number.isFinite(rr) ? lr - rr : NaN;
  const enough = lt >= minTargets && rt >= minTargets;
  const side = enough && asym >= minGap ? "left" : enough && asym <= -minGap ? "right" : null;
  const r2 = (x: number) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : NaN);
  return { left_targets: lt, right_targets: rt, left_miss_rate: r2(lr), right_miss_rate: r2(rr), asymmetry: r2(asym), side };
}
