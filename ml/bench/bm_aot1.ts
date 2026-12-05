/**
 * BM-AOT-1: does exemplar similarity (packages/vision/src/aot.ts, the code the app runs) mean anything?
 *
 * Data: the 491 upper-limb exercise videos (MediaPipe landmarks, ml/bench/export_aot_series.py). Every comparison pairs an
 * exemplar clip with an attempt clip from a DIFFERENT subject (no person in both roles of a pair).
 *  A. Right exercise vs wrong exercise: exemplar = complete clip of exercise e; attempts = complete clips of every
 *     exercise. AUC of similarity for "same exercise" (per exemplar, then pooled).
 *  B. Complete vs incomplete: same exercise, attempts complete vs incomplete. AUC of similarity and of extentRatio.
 * Variants: feature kind (arm / hand), normalisation (shape / raw). Also reports the pooled distance medians used to set the similarity scale (AOT_SCALE).
 *
 * Usage: pnpm --filter @regain/vision exec tsx ../../ml/bench/bm_aot1.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { aotFeatures, aotTrajectory, AOT_POSE_IDX, compareTrajectories, dtwDistance, extent, type AotKind, type Frame, type P2 } from "../../packages/vision/src/index";

const ROOT = join(__dirname, "../..");
const OUT = join(ROOT, "docs/benchmark/results/bm_aot1");
interface Clip { clip: string; subject: number; exercise: number; complete: boolean; side: "left" | "right"; t_ms: number[]; pose: (number | null)[]; hands: (number | null)[]; hand_label: number[] }
const clips: Clip[] = JSON.parse(gunzipSync(readFileSync(join(ROOT, "ml/cache/aot_series.json.gz"))).toString());
const POSE_IDX = [11, 12, 13, 14, 15, 16, 23, 24];
const EX: Record<number, string> = { 1: "lift_object", 2: "extend_elbow", 3: "lift_wrist", 4: "open_hand" };

function frames(c: Clip): Frame[] {
  return c.t_ms.map((t, i) => {
    const pose: Frame["pose"] = [];
    POSE_IDX.forEach((k, j) => {
      const o = (i * 8 + j) * 3, x = c.pose[o], y = c.pose[o + 1], v = c.pose[o + 2];
      pose[k] = x == null || y == null ? undefined : { x, y, visibility: v ?? 0 };
    });
    const hand = (h: number): readonly P2[] | null => {
      const o = (i * 2 + h) * 42;
      if (c.hands[o] == null) return null;
      return Array.from({ length: 21 }, (_, k) => [c.hands[o + 2 * k]!, c.hands[o + 2 * k + 1]!] as P2);
    };
    const lab = (h: number) => (c.hand_label[i * 2 + h] === 0 ? "Left" : c.hand_label[i * 2 + h] === 1 ? "Right" : null);
    return { tMs: t, pose, hands: [hand(0), hand(1)], handedness: [lab(0), lab(1)] };
  });
}

function auc(pos: number[], neg: number[]): number {
  if (!pos.length || !neg.length) return NaN;
  let s = 0;
  for (const p of pos) for (const n of neg) s += p > n ? 1 : p === n ? 0.5 : 0;
  return s / (pos.length * neg.length);
}
const q = (xs: number[], p: number) => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))] ?? NaN; };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

const traj: Record<AotKind, Map<string, number[][] | null>> = { arm: new Map(), hand: new Map() };
for (const c of clips) {
  const fr = frames(c);
  for (const k of ["arm", "hand"] as AotKind[]) traj[k].set(c.clip, aotTrajectory(fr.map((f) => aotFeatures(f, c.side, k))));
}

const summary: Record<string, unknown> = { clips: clips.length, subjects: new Set(clips.map((c) => c.subject)).size };
const rows: string[] = ["kind,mode,exercise,taskA_auc,taskB_sim_auc,taskB_extent_auc,same_median_d,diff_median_d,n_exemplars"];
for (const kind of ["arm", "hand"] as AotKind[]) {
  for (const mode of ["shape", "raw"] as const) {
    const perEx: Record<string, unknown> = {};
    const allA: { pos: number[]; neg: number[] } = { pos: [], neg: [] };
    const allD: { same: number[]; diff: number[]; sSame: number[]; sDiff: number[] } = { same: [], diff: [], sSame: [], sDiff: [] };
    for (const e of [1, 2, 3, 4]) {
      // One exemplar per subject (their first complete clip) keeps subjects equally weighted.
      const exemplars = [...new Map(clips.filter((c) => c.exercise === e && c.complete && traj[kind].get(c.clip)).map((c) => [c.subject, c])).values()];
      const A = { pos: [] as number[], neg: [] as number[] }, Bs = { pos: [] as number[], neg: [] as number[] }, Be = { pos: [] as number[], neg: [] as number[] };
      const dSame: number[] = [], dDiff: number[] = [], sSame: number[] = [], sDiff: number[] = [];
      for (const x of exemplars) {
        const tx = traj[kind].get(x.clip)!;
        for (const y of clips) {
          if (y.subject === x.subject) continue;
          const ty = traj[kind].get(y.clip);
          if (!ty) continue;
          const cmp = compareTrajectories(tx, ty, kind, mode);
          // AUCs use the unrounded distance (the shown similarity is rounded and saturates, which would create ties).
          const score = Number.isFinite(cmp.distance) ? -cmp.distance : -1e9;
          if (y.complete) {
            (y.exercise === e ? A.pos : A.neg).push(score);
            (y.exercise === e ? dSame : dDiff).push(cmp.distance);
            (y.exercise === e ? sSame : sDiff).push(cmp.similarity);
          }
          if (y.exercise === e) { (y.complete ? Bs.pos : Bs.neg).push(score); (y.complete ? Be.pos : Be.neg).push(cmp.extentRatio); }
        }
      }
      allA.pos.push(...A.pos); allA.neg.push(...A.neg);
      allD.same.push(...dSame); allD.diff.push(...dDiff); allD.sSame.push(...sSame); allD.sDiff.push(...sDiff);
      const res = { taskA_auc: r3(auc(A.pos, A.neg)), taskB_sim_auc: r3(auc(Bs.pos, Bs.neg)), taskB_extent_auc: r3(auc(Be.pos, Be.neg)),
        same_median_d: r3(q(dSame, 0.5)), diff_median_d: r3(q(dDiff, 0.5)), same_median_sim: r3(q(sSame, 0.5)), diff_median_sim: r3(q(sDiff, 0.5)), n_exemplars: exemplars.length };
      perEx[EX[e]!] = res;
      rows.push([kind, mode, EX[e], res.taskA_auc, res.taskB_sim_auc, res.taskB_extent_auc, res.same_median_d, res.diff_median_d, res.n_exemplars].join(","));
    }
    summary[`${kind}_${mode}`] = { pooled_taskA_auc: r3(auc(allA.pos, allA.neg)), pooled_same_median_d: r3(q(allD.same, 0.5)),
      pooled_diff_median_d: r3(q(allD.diff, 0.5)), pooled_same_median_sim: r3(q(allD.sSame, 0.5)), pooled_diff_median_sim: r3(q(allD.sDiff, 0.5)), per_exercise: perEx };
    console.log(kind, mode, "pooled A AUC", r3(auc(allA.pos, allA.neg)), "same/diff median d", r3(q(allD.same, 0.5)), r3(q(allD.diff, 0.5)), "sim", r3(q(allD.sSame, 0.5)), r3(q(allD.sDiff, 0.5)));
  }
}
// ---- C. Arm features on VR-AOT (front view, seated avatar, 33 gestures × left/right arm). Exemplar = one side's
// version of gesture g; attempts = the OTHER side's versions of all 33 gestures (positive: the same gesture). Same mocap
// performer and avatar for both sides, so this is an optimistic upper bound for people; it tests the body-relative,
// side-independent arm features and the DTW, not generalisation across people.
const vr = join(ROOT, "ml/cache/vraot/landmarks.json.gz");
interface VR { gesture: string; n: number; side: "left" | "right"; det: number; tMs: number[]; pose: (number | null)[] }
try {
  const vids: VR[] = JSON.parse(gunzipSync(readFileSync(vr)).toString());
  const vrFrames = (v: VR): Frame[] => v.tMs.map((t, i) => {
    const pose: Frame["pose"] = [];
    AOT_POSE_IDX.forEach((k, j) => {
      const o = (i * AOT_POSE_IDX.length + j) * 3, x = v.pose[o], y = v.pose[o + 1];
      pose[k] = x == null || y == null ? undefined : { x, y, visibility: v.pose[o + 2] ?? 0 };
    });
    return { tMs: t, pose, hands: [null, null] };
  });
  for (const mode of ["shape", "raw"] as const) {
    const tr = new Map(vids.map((v) => [`${v.gesture}|${v.side}`, aotTrajectory(vrFrames(v).map((f) => aotFeatures(f, v.side, "arm")))]));
    const pos: number[] = [], neg: number[] = [], dPos: number[] = [], dNeg: number[] = [], sp: number[] = [], sn: number[] = [], perG: Record<string, number> = {};
    let usable = 0;
    for (const x of vids) {
      const tx = tr.get(`${x.gesture}|${x.side}`);
      if (!tx) continue;
      usable++;
      const p: number[] = [], ng: number[] = [];
      for (const y of vids) {
        if (y.side === x.side) continue;
        const ty = tr.get(`${y.gesture}|${y.side}`);
        if (!ty) continue;
        const c = compareTrajectories(tx, ty, "arm", mode);
        (y.gesture === x.gesture ? p : ng).push(Number.isFinite(c.distance) ? -c.distance : -1e9);
        (y.gesture === x.gesture ? sp : sn).push(c.similarity);
        (y.gesture === x.gesture ? dPos : dNeg).push(c.distance);
      }
      pos.push(...p); neg.push(...ng);
      if (p.length) perG[`${x.gesture}_${x.side}`] = r3(auc(p, ng));
    }
    // Top-1: is the same gesture (other side) the best match among the 33?
    let top1 = 0, n1 = 0;
    for (const x of vids) {
      const tx = tr.get(`${x.gesture}|${x.side}`);
      if (!tx) continue;
      let best = "", bs = -1;
      for (const y of vids) {
        if (y.side === x.side) continue;
        const ty = tr.get(`${y.gesture}|${y.side}`);
        if (!ty) continue;
        const sim = 1 - compareTrajectories(tx, ty, "arm", mode).distance;
        if (sim > bs) { bs = sim; best = y.gesture; }
      }
      n1++; if (best === x.gesture) top1++;
    }
    summary[`vraot_arm_${mode}`] = { videos: vids.length, usable, auc_same_gesture: r3(auc(pos, neg)), top1: r3(top1 / Math.max(1, n1)),
      same_median_d: r3(q(dPos, 0.5)), diff_median_d: r3(q(dNeg, 0.5)), diff_q10_d: r3(q(dNeg, 0.1)),
      same_median_sim: r3(q(sp, 0.5)), diff_median_sim: r3(q(sn, 0.5)), diff_q90_sim: r3(q(sn, 0.9)), per_exemplar_auc: perG };
    console.log("VR-AOT arm", mode, JSON.stringify({ ...(summary[`vraot_arm_${mode}`] as object), per_exemplar_auc: undefined }));
  }
} catch (e) { console.warn("VR-AOT landmarks not found, part C skipped", (e as Error).message); }

// Sanity: DTW is symmetric-ish and zero on identical input.
const any = [...traj.arm.values()].find(Boolean)!;
summary.sanity = { self_distance: dtwDistance(any, any), extent: r3(extent(any)) };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 1) + "\n");
writeFileSync(join(OUT, "by_exercise.csv"), rows.join("\n") + "\n");
console.log("wrote", OUT);
