/**
 * Per-repetition kinematic features. This is a line-by-line port of `clip_features` in
 * ml/bench/bm_exercise_videos.py so the browser computes exactly what the benchmark measured
 * (verified by test/parity.test.ts against Python-generated golden values).
 */
import { angleAt, dist, mid, NAN2, type P2 } from "./geometry";
import {
  argmaxNumpy, isFiniteNum, nanMax, nanMean, nanMedian, nanPercentile, nanStd, robustRange, smoothSeries,
} from "./num";
import { HAND, POSE, type Frame } from "./types";

/**
 * Features used for scoring. Deliberately excluded:
 * - non-movement features (pose_det, hand_det, arm_vis, frame count): recording bias, see BENCHMARK_REPORT §2;
 * - wrist_n_peaks: numerically unstable (counts strict ">" on near-ties, so float rounding changes it; dropping it changes
 *   personal-model AUC by ≤ 0.004). Still computed for diagnostics.
 */
export const FEATURE_NAMES = [
  "elbow_rng", "elbow_max", "shflex_rng", "shflex_max", "wrist_rise_rng", "wrist_rise_max",
  "trunk_disp_max", "wrist_speed_mean", "open_rng", "open_max", "spread_rng", "thumb_pinky_rng",
  "wrist_ext_rng", "wrist_ext_min",
] as const;
export type FeatureName = (typeof FEATURE_NAMES)[number];
export type ClipFeatures = Record<FeatureName, number> & {
  side: 0 | 1; pose_det: number; hand_det: number; arm_vis: number; wrist_n_peaks: number;
};

const SH = [POSE.L_SHOULDER, POSE.R_SHOULDER] as const;
const EL = [POSE.L_ELBOW, POSE.R_ELBOW] as const;
const WR = [POSE.L_WRIST, POSE.R_WRIST] as const;
const HIP = [POSE.L_HIP, POSE.R_HIP] as const;

const pt = (f: Frame, i: number): P2 => {
  const p = f.pose?.[i];
  return p && isFiniteNum(p.x) && isFiniteNum(p.y) ? [p.x, p.y] : NAN2;
};
const vis = (f: Frame, i: number): number => f.pose?.[i]?.visibility ?? NaN;
const hp = (h: readonly P2[] | null, i: number): P2 => (h ? (h[i] ?? NAN2) : NAN2);
const pctOrNaN = (xs: number[], q: number) => (xs.some(Number.isFinite) ? nanPercentile(xs, q) : NaN);

export function clipFeatures(frames: readonly Frame[]): ClipFeatures {
  const T = frames.length;
  const poseDet = nanMean(frames.map((f) => (Number.isFinite(pt(f, SH[0])[0]) ? 1 : 0)));
  const handDet = nanMean(frames.map((f) => (Number.isFinite(hp(f.hands[0], 0)[0]) ? 1 : 0)));

  const sw = nanMedian(frames.map((f) => dist(pt(f, SH[0]), pt(f, SH[1]))));
  const scale = Number.isFinite(sw) && sw > 1e-3 ? sw : 0.2;

  const spread = (s: 0 | 1) => nanStd(frames.map((f) => pt(f, WR[s])[1])) + nanStd(frames.map((f) => pt(f, WR[s])[0]));
  const side = argmaxNumpy([spread(0), spread(1)]) as 0 | 1;
  const sh = frames.map((f) => pt(f, SH[side]));
  const el = frames.map((f) => pt(f, EL[side]));
  const wr = frames.map((f) => pt(f, WR[side]));
  const hip = frames.map((f) => pt(f, HIP[side]));

  const elbow = frames.map((_, i) => angleAt(sh[i]!, el[i]!, wr[i]!));
  const shFlex = frames.map((_, i) => angleAt(hip[i]!, sh[i]!, el[i]!));
  const wristRise = frames.map((_, i) => (sh[i]![1] - wr[i]![1]) / scale);

  const visAll = frames.flatMap((f) => [vis(f, SH[side]), vis(f, EL[side]), vis(f, WR[side])]);
  const armVis = visAll.some(Number.isFinite) ? nanMean(visAll) : 0;

  const mids = frames.map((f) => mid(pt(f, SH[0]), pt(f, SH[1])));
  let trunkDisp = NaN;
  if (mids.some((m) => Number.isFinite(m[0]))) {
    const head = mids.slice(0, Math.max(5, Math.floor(T / 10)));
    const start: P2 = [nanMedian(head.map((m) => m[0])), nanMedian(head.map((m) => m[1]))];
    trunkDisp = nanMax(mids.map((m) => dist(m, start))) / scale;
  }

  // Same operation order as NumPy: scale first, then diff, then sqrt(dx²+dy²) (not hypot), to keep tie-breaking identical.
  const wx = smoothSeries(wr.map((p) => p[0])).map((x) => x / scale);
  const wy = smoothSeries(wr.map((p) => p[1])).map((y) => y / scale);
  const v = T > 2
    ? wx.slice(1).map((_, i) => { const dx = wx[i + 1]! - wx[i]!, dy = wy[i + 1]! - wy[i]!; return Math.sqrt(dx * dx + dy * dy); })
    : [NaN];
  const speedMean = v.some(Number.isFinite) ? nanMean(v) : NaN;
  let nPeaks = NaN;
  if (v.length > 3) {
    const m = nanMean(v);
    nPeaks = 0;
    for (let i = 1; i < v.length - 1; i++) if (v[i]! > v[i - 1]! && v[i]! > v[i + 1]! && v[i]! > m) nPeaks++;
  }

  const counts = [0, 1].map((s) => frames.filter((f) => Number.isFinite(hp(f.hands[s as 0 | 1], 0)[0])).length);
  const k = argmaxNumpy(counts) as 0 | 1;
  const hk = frames.map((f) => f.hands[k]);
  const tips = [HAND.INDEX_TIP, HAND.MIDDLE_TIP, HAND.RING_TIP, HAND.PINKY_TIP];
  const palm = hk.map((h) => dist(hp(h, HAND.MIDDLE_MCP), hp(h, HAND.WRIST)) + 1e-9);
  const open = hk.map((h, i) => tips.reduce((s, t) => s + dist(hp(h, t), hp(h, HAND.WRIST)), 0) / tips.length / palm[i]!);
  const spreadF = hk.map((h, i) => {
    let s = 0;
    for (let j = 0; j < tips.length - 1; j++) s += dist(hp(h, tips[j + 1]!), hp(h, tips[j]!));
    return s / (tips.length - 1) / palm[i]!;
  });
  const thumbPinky = hk.map((h, i) => dist(hp(h, HAND.THUMB_TIP), hp(h, HAND.PINKY_TIP)) / palm[i]!);
  const wristExt = hk.map((h, i) => angleAt(el[i]!, wr[i]!, hp(h, HAND.MIDDLE_MCP)));

  return {
    side, pose_det: poseDet, hand_det: handDet,
    elbow_rng: robustRange(elbow), elbow_max: pctOrNaN(elbow, 95),
    shflex_rng: robustRange(shFlex), shflex_max: pctOrNaN(shFlex, 95),
    wrist_rise_rng: robustRange(wristRise), wrist_rise_max: pctOrNaN(wristRise, 95),
    arm_vis: armVis, trunk_disp_max: trunkDisp, wrist_speed_mean: speedMean, wrist_n_peaks: nPeaks,
    open_rng: robustRange(open), open_max: pctOrNaN(open, 95), spread_rng: robustRange(spreadF),
    thumb_pinky_rng: robustRange(thumbPinky), wrist_ext_rng: robustRange(wristExt), wrist_ext_min: pctOrNaN(wristExt, 5),
  };
}
