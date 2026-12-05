/**
 * Action observation (M6): compare an attempt's movement with an exemplar's.
 *
 * Features per frame are body-relative so people of any size, at any distance, on either side can be compared:
 *  - "arm": wrist and elbow position relative to the moving shoulder, in shoulder widths, x signed outward from the body
 *    midline and y up (4 channels). A left-arm exemplar therefore compares directly with a right-arm attempt.
 *  - "hand": hand openness and hand height (2 channels), for close-up hand movements.
 * Each series is gap-filled, made relative to its own starting posture (the median of the first frames: rest pose
 * differs between people), trimmed to the moving part, and resampled to a fixed length. Distance is dynamic time warping
 * (Sakoe–Chiba band) averaged along the path, so speed differences do not count against the person.
 *
 * Similarity is shown as encouragement ("72% like the example"), never as a grade (scale: AOT_SCALE, from BM-AOT-1).
 */
import { dist, type P2 } from "./geometry";
import { interpolateBoth } from "./num";
import { signal, type Side } from "./signals";
import { POSE, type Frame } from "./types";

export type AotKind = "arm" | "hand";
export const AOT_LEN = 48;

const VIS = 0.5;
const pt = (f: Frame, i: number): P2 | null => {
  const p = f.pose?.[i];
  return p && p.visibility >= VIS ? [p.x, p.y] : null;
};

/** One frame's feature vector (NaN where not measurable). */
export function aotFeatures(f: Frame, side: Side, kind: AotKind): number[] {
  if (kind === "hand") return [signal("hand_openness", f, side), signal("hand_height", f, side)];
  const [sh, el, wr, osh] = side === "left"
    ? [POSE.L_SHOULDER, POSE.L_ELBOW, POSE.L_WRIST, POSE.R_SHOULDER]
    : [POSE.R_SHOULDER, POSE.R_ELBOW, POSE.R_WRIST, POSE.L_SHOULDER];
  const s = pt(f, sh), o = pt(f, osh), e = pt(f, el), w = pt(f, wr);
  if (!s || !o) return [NaN, NaN, NaN, NaN];
  const sw = dist(s, o);
  if (sw < 1e-3) return [NaN, NaN, NaN, NaN];
  const out = Math.sign(s[0] - o[0]) || 1;
  const rel = (p: P2 | null) => (p ? [(out * (p[0] - s[0])) / sw, (s[1] - p[1]) / sw] : [NaN, NaN]);
  return [...rel(w), ...rel(e)];
}

/** Linear resampling of each channel to n points. */
function resample(ch: number[][], n: number): number[][] {
  return ch.map((x) => Array.from({ length: n }, (_, i) => {
    const t = (i * (x.length - 1)) / Math.max(1, n - 1), a = Math.floor(t), b = Math.min(x.length - 1, a + 1);
    return x[a]! + (x[b]! - x[a]!) * (t - a);
  }));
}
const median = (xs: number[]) => { const a = [...xs].sort((p, q) => p - q); return a.length ? a[a.length >> 1]! : 0; };

/**
 * Feature rows (frames × channels) → a normalised trajectory (AOT_LEN × channels), or null when under half the frames
 * were measurable. Trimming keeps the span where the movement is above 10% of its own peak (with a small margin).
 */
export function aotTrajectory(rows: number[][], n = AOT_LEN): number[][] | null {
  if (rows.length < 4) return null;
  const C = rows[0]!.length;
  const valid = rows.filter((r) => r.every(Number.isFinite)).length;
  if (valid < rows.length / 2) return null;
  let ch = Array.from({ length: C }, (_, c) => interpolateBoth(rows.map((r) => r[c]!)));
  const k = Math.max(1, Math.round(rows.length * 0.1));
  ch = ch.map((x) => { const b = median(x.slice(0, k)); return x.map((v) => v - b); });
  const mag = ch[0]!.map((_, i) => Math.hypot(...ch.map((x) => x[i]!)));
  const peak = Math.max(...mag);
  if (peak > 1e-6) {
    const on = mag.map((m) => m > 0.1 * peak);
    let a = on.indexOf(true), b = on.lastIndexOf(true);
    const margin = Math.round(rows.length * 0.05);
    a = Math.max(0, a - margin); b = Math.min(rows.length - 1, b + margin);
    if (b - a >= 3) ch = ch.map((x) => x.slice(a, b + 1));
  }
  const rs = resample(ch, n);
  return rs[0]!.map((_, i) => rs.map((x) => x[i]!));
}

/** Mean per-step Euclidean cost along the best DTW path, within a Sakoe–Chiba band (fraction of the length). */
export function dtwDistance(a: number[][], b: number[][], band = 0.2): number {
  const n = a.length, m = b.length;
  const w = Math.max(Math.abs(n - m), Math.ceil(band * Math.max(n, m)));
  const INF = Number.POSITIVE_INFINITY;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const L = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  D[0]![0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = Math.max(1, i - w); j <= Math.min(m, i + w); j++) {
      const cost = Math.hypot(...a[i - 1]!.map((v, c) => v - b[j - 1]![c]!));
      const opts: [number, number][] = [[D[i - 1]![j - 1]!, L[i - 1]![j - 1]!], [D[i - 1]![j]!, L[i - 1]![j]!], [D[i]![j - 1]!, L[i]![j - 1]!]];
      let best = opts[0]!;
      for (const o of opts) if (o[0] < best[0]) best = o;
      D[i]![j] = best[0] + cost;
      L[i]![j] = best[1] + 1;
    }
  }
  return D[n]![m]! / Math.max(1, L[n]![m]!);
}

/** Size of a trajectory: the largest distance from its start posture. */
export const extent = (tr: number[][]) => Math.max(0, ...tr.map((r) => Math.hypot(...r)));

/**
 * Distance → similarity (logistic). Anchored on BM-AOT-1 distances (docs/benchmark/BENCHMARK_REPORT.md §12): the same
 * movement done by another person (hand features, exercise videos) or with the other arm (arm features, VR-AOT) has a
 * median distance of about 0.13–0.15; a different movement about 0.52–0.55. `mid` sits halfway (50%), and `width` puts
 * the typical same-movement distance near 95% and the typical different-movement distance near 5%. The ranking (and so
 * every AUC in the report) does not depend on this mapping; only the shown percentage does.
 */
export const AOT_SCALE: Record<AotKind, { mid: number; width: number }> = { arm: { mid: 0.34, width: 0.065 }, hand: { mid: 0.34, width: 0.065 } };
const toSimilarity = (d: number, kind: AotKind) => 1 / (1 + Math.exp((d - AOT_SCALE[kind].mid) / AOT_SCALE[kind].width));

export interface AotComparison {
  /** 0..1, shown as a percentage of "like the example". */
  similarity: number;
  /** Attempt's movement size relative to the exemplar's (1 = as big). */
  extentRatio: number;
  distance: number;
}

/** Below this share of the exemplar's size the attempt counts as "no movement seen" (similarity 0). */
export const AOT_MIN_EXTENT = 0.15;

export function compareTrajectories(exemplar: number[][], attempt: number[][], kind: AotKind, mode: "shape" | "raw" = "shape"): AotComparison {
  const ex = extent(exemplar) || 1, at = extent(attempt);
  const extentRatio = Math.round((at / ex) * 100) / 100;
  if (at / ex < AOT_MIN_EXTENT) return { similarity: 0, extentRatio, distance: NaN };
  // "shape": each trajectory scaled by its own size, so a smaller (weaker) movement of the right shape still scores as
  // like the example and its size is reported separately (extentRatio). "raw": both in the exemplar's units.
  const d = dtwDistance(exemplar.map((r) => r.map((v) => v / ex)), attempt.map((r) => r.map((v) => v / (mode === "shape" ? at : ex))));
  return { similarity: Math.round(toSimilarity(d, kind) * 100) / 100, extentRatio, distance: Math.round(d * 1000) / 1000 };
}

/**
 * Compare a whole recording with an exemplar when the person may start late, pause, or repeat the movement: slide
 * windows of 0.7×, 1× and 1.3× the exemplar's duration over the recording (¼ s steps) and keep the best match. The
 * movement size is taken from that best window. Rows carry their timestamp (ms) and the per-frame features.
 */
export function compareBestWindow(exemplar: number[][], exemplarMs: number, rows: { tMs: number; f: number[] }[], kind: AotKind,
  mode: "shape" | "raw" = "shape"): AotComparison & { startMs: number; endMs: number } {
  const none = { similarity: 0, extentRatio: 0, distance: NaN, startMs: NaN, endMs: NaN };
  if (rows.length < 4) return none;
  const t0 = rows[0]!.tMs, t1 = rows[rows.length - 1]!.tMs;
  let best: (AotComparison & { startMs: number; endMs: number }) | null = null;
  const consider = (a: number, b: number) => {
    const win = rows.filter((r) => r.tMs >= a && r.tMs <= b).map((r) => r.f);
    const tr = aotTrajectory(win);
    if (!tr) return;
    const c = compareTrajectories(exemplar, tr, kind, mode);
    const better = !best || c.similarity > best.similarity || (c.similarity === best.similarity && c.extentRatio > best.extentRatio)
      || (best.similarity === 0 && c.similarity === 0 && c.extentRatio > best.extentRatio);
    if (better) best = { ...c, startMs: a - t0, endMs: b - t0 };
  };
  if (t1 - t0 <= exemplarMs * 1.3) consider(t0, t1);
  for (const k of [0.7, 1, 1.3]) {
    const len = exemplarMs * k;
    for (let a = t0; a + len <= t1 + 1; a += 250) consider(a, a + len);
  }
  return best ?? none;
}
