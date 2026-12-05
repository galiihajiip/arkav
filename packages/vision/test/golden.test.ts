/**
 * Golden test on real recordings (Block 08 acceptance): does the live engine tell complete from incomplete
 * repetitions in the public upper-limb exercise videos ("Lifting the Wrist", "Opening the Hand")?
 *
 * Protocol (personal calibration, no leakage): for each clip, the subject's *other* complete clips calibrate rest and
 * target (p5/p95, as a therapist-guided demonstration would); the engine then runs frame by frame on the held-out clip.
 * Predicted "complete" = the repetition state machine reached the target (with dwell). Reported: accuracy, balanced
 * accuracy, sensitivity, specificity, coverage. Data: ml/cache/golden/hand_clips.json.gz (ml/bench/export_golden_hand.py);
 * skipped when absent (CI has no dataset). REGAIN_GOLDEN_WRITE=1 writes docs/benchmark/results/golden_hand_block08.json.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { calibrateFromSamples, ExerciseRunner, exerciseById, signal, type Frame, type P2, type Side } from "../src";

const DATA = new URL("../../../ml/cache/golden/hand_clips.json.gz", import.meta.url);
const OUT = new URL("../../../docs/benchmark/results/golden_hand_block08.json", import.meta.url);
interface Clip { clip: string; subject: string; exercise: number; complete: boolean; t_ms: number[]; pose: (number | null)[]; hands: (number | null)[]; labels: (("Left" | "Right") | null)[][] }

function frames(c: Clip, poseIdx: number[]): Frame[] {
  return c.t_ms.map((t, i) => {
    const pose: Frame["pose"] = [];
    let anyPose = false;
    poseIdx.forEach((pi, k) => {
      const o = (i * poseIdx.length + k) * 3;
      const [x, y, v] = [c.pose[o], c.pose[o + 1], c.pose[o + 2]];
      if (x != null && y != null && v != null) { pose[pi] = { x, y, visibility: v }; anyPose = true; }
    });
    const hand = (slot: number): P2[] | null => {
      const o = (i * 2 + slot) * 42;
      if (c.hands[o] == null) return null;
      return Array.from({ length: 21 }, (_, j) => [c.hands[o + 2 * j]!, c.hands[o + 2 * j + 1]!] as P2);
    };
    return { tMs: t, pose: anyPose ? pose : null, hands: [hand(0), hand(1)], handedness: [c.labels[i]?.[0] ?? null, c.labels[i]?.[1] ?? null] };
  });
}

function sideOf(c: Clip): Side {
  const n = c.labels.flat().reduce((a, l) => a + (l === "Left" ? -1 : l === "Right" ? 1 : 0), 0);
  return n < 0 ? "left" : "right";
}

function evaluate(clips: Clip[], poseIdx: number[], exId: string) {
  const def = exerciseById(exId)!;
  const name = def.signals.close_up!;
  const prepared = clips.map((c) => ({ c, f: frames(c, poseIdx), side: sideOf(c) }));
  let tp = 0, tn = 0, fp = 0, fn = 0, skipped = 0;
  const rows: { clip: string; complete: boolean; predicted: boolean | null; peak: number }[] = [];
  for (const { c, f, side } of prepared) {
    const others = prepared.filter((o) => o.c.subject === c.subject && o.c.complete && o.c.clip !== c.clip);
    const values = others.flatMap((o) => o.f.map((fr) => signal(name, fr, o.side)));
    let cal;
    try { cal = calibrateFromSamples(values, def.direction); } catch { skipped++; rows.push({ clip: c.clip, complete: c.complete, predicted: null, peak: NaN }); continue; }
    const runner = new ExerciseRunner(def, { side, framing: "close_up", calibration: cal });
    let reached = false, peak = -Infinity;
    for (const fr of f) {
      const s = runner.push(fr);
      if (Number.isFinite(s.progress)) peak = Math.max(peak, s.progress);
      if (s.phase === "target" || s.phase === "returning" || s.event?.type === "rep") reached = true;
    }
    rows.push({ clip: c.clip, complete: c.complete, predicted: reached, peak: Math.round(peak * 1000) / 1000 });
    if (c.complete && reached) tp++; else if (c.complete) fn++; else if (reached) fp++; else tn++;
  }
  const n = tp + tn + fp + fn;
  const sens = tp / (tp + fn), spec = tn / (tn + fp);
  return { exercise: exId, clips: clips.length, evaluated: n, coverage: n / clips.length, skipped, accuracy: (tp + tn) / n,
    balancedAccuracy: (sens + spec) / 2, sensitivity: sens, specificity: spec, confusion: { tp, fn, fp, tn }, rows };
}

const available = existsSync(DATA);
describe.skipIf(!available)("golden: complete vs incomplete on real exercise videos", () => {
  const data = available ? JSON.parse(gunzipSync(readFileSync(DATA)).toString()) as { pose_idx: number[]; clips: Clip[] } : null;
  const results: ReturnType<typeof evaluate>[] = [];
  for (const [ex, id] of [[4, "open_hand"], [3, "lift_wrist"]] as const) {
    it(`${id}: reported accuracy, clearly better than chance`, () => {
      const r = evaluate(data!.clips.filter((c) => c.exercise === ex), data!.pose_idx, id);
      results.push(r);
      console.log(`${id}: n=${r.evaluated}/${r.clips} acc=${r.accuracy.toFixed(3)} bal=${r.balancedAccuracy.toFixed(3)} sens=${r.sensitivity.toFixed(3)} spec=${r.specificity.toFixed(3)} ${JSON.stringify(r.confusion)}`);
      expect(r.coverage).toBeGreaterThan(0.8);
      expect(r.balancedAccuracy).toBeGreaterThan(0.6);
      if (process.env.REGAIN_GOLDEN_WRITE === "1" && results.length === 2) {
        writeFileSync(OUT, JSON.stringify({ protocol: "per-subject calibration from the subject's other complete clips (p5/p95), live ExerciseRunner frame by frame; complete = target reached with dwell", data: "upper-limb exercise videos via MediaPipe 1.3.0 (stride 2)", results: results.map(({ rows, ...x }) => ({ ...x, rows })) }, null, 1) + "\n");
      }
    });
  }
});
