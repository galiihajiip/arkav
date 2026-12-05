/**
 * Face module (M3): asymmetry features (twin of ml/bench/face_features.py, parity-tested), a quality guard, a personal
 * baseline with change-from-baseline scoring, and face exercises with a symmetry meter.
 *
 * Evidence (BM-FACE-1, docs/benchmark/BENCHMARK_REPORT.md §10): on a public stroke/non-stroke photo set, landmark
 * asymmetry separates the classes (AUC 0.95 with pseudo-subject grouping), but image properties alone reach 0.86 (source
 * bias). REGAIN therefore never shows a population "stroke score": it compares a person with their own baseline, and a
 * large change routes to the BE-FAST guidance (call 119), never to "normal" or "no stroke".
 */
import type { P2 } from "./geometry";
import { RepCounter, type RepConfig, type RepEvent } from "./reps";

export interface FaceObs {
  points: readonly P2[];               // 478 MediaPipe face landmarks, normalised to the image
  blend: Record<string, number> | null; // 52 blendshapes
  count: number;                        // faces detected (2 = someone else in view)
  aspect: number;                       // image width / height
}

const R_EYE_OUT = 33, R_EYE_IN = 133, L_EYE_IN = 362, L_EYE_OUT = 263;
const R_UPPER = 159, R_LOWER = 145, L_UPPER = 386, L_LOWER = 374;
const R_BROW = 105, L_BROW = 334, R_MOUTH = 61, L_MOUTH = 291, R_ALA = 98, L_ALA = 327, NOSE_TIP = 1;

export const FACE_FEATURES = ["brow", "eye", "mouth_v", "mouth_h", "nasolabial", "bs_smile", "bs_blink", "bs_brow", "bs_frown", "bs_cheek"] as const;
export type FaceFeature = (typeof FACE_FEATURES)[number];
export type FaceFeatures = Record<FaceFeature, number> & { yaw: number; roll: number };
const BS: Record<string, [string, string]> = {
  smile: ["mouthSmileLeft", "mouthSmileRight"], blink: ["eyeBlinkLeft", "eyeBlinkRight"], brow: ["browDownLeft", "browDownRight"],
  frown: ["mouthFrownLeft", "mouthFrownRight"], cheek: ["cheekSquintLeft", "cheekSquintRight"],
};

/** Align (inner-eye line horizontal), scale by inter-ocular distance; returns points in IOD units + yaw/roll proxies. */
export function alignFace(points: readonly P2[], aspect: number): { q: P2[]; yaw: number; roll: number } {
  const p = points.map(([x, y]) => [x * aspect, y] as const);
  const a = p[R_EYE_IN]!, b = p[L_EYE_IN]!;
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const c = Math.cos(-ang), s = Math.sin(-ang);
  const ox = (a[0] + b[0]) / 2, oy = (a[1] + b[1]) / 2;
  // Same as numpy (p - o) @ [[c, s], [-s, c]]
  let q = p.map(([x, y]) => [(x - ox) * c + (y - oy) * -s, (x - ox) * s + (y - oy) * c] as P2);
  const re = [(q[R_EYE_OUT]![0] + q[R_EYE_IN]![0]) / 2, (q[R_EYE_OUT]![1] + q[R_EYE_IN]![1]) / 2];
  const le = [(q[L_EYE_OUT]![0] + q[L_EYE_IN]![0]) / 2, (q[L_EYE_OUT]![1] + q[L_EYE_IN]![1]) / 2];
  const iod = Math.max(Math.hypot(le[0]! - re[0]!, le[1]! - re[1]!), 1e-9);
  q = q.map(([x, y]) => [x / iod, y / iod] as P2);
  const yaw = q[NOSE_TIP]![0] - (q[R_EYE_OUT]![0] + q[L_EYE_OUT]![0]) / 2;
  return { q, yaw, roll: (ang * 180) / Math.PI };
}

export function faceFeatures(points: readonly P2[], aspect: number, blend: Record<string, number> | null): FaceFeatures {
  const { q, yaw, roll } = alignFace(points, aspect);
  const eyeY = (q[R_EYE_OUT]![1] + q[L_EYE_OUT]![1] + q[R_EYE_IN]![1] + q[L_EYE_IN]![1]) / 4;
  const midX = (q[R_EYE_IN]![0] + q[L_EYE_IN]![0]) / 2;
  const d = (a: number, b: number) => Math.hypot(q[a]![0] - q[b]![0], q[a]![1] - q[b]![1]);
  const f = {
    brow: Math.abs((q[R_BROW]![1] - eyeY) - (q[L_BROW]![1] - eyeY)),
    eye: Math.abs((q[R_LOWER]![1] - q[R_UPPER]![1]) - (q[L_LOWER]![1] - q[L_UPPER]![1])),
    mouth_v: Math.abs(q[R_MOUTH]![1] - q[L_MOUTH]![1]),
    mouth_h: Math.abs(Math.abs(midX - q[R_MOUTH]![0]) - Math.abs(q[L_MOUTH]![0] - midX)),
    nasolabial: Math.abs(d(R_MOUTH, R_ALA) - d(L_MOUTH, L_ALA)),
  } as Record<string, number>;
  for (const [k, [l, r]] of Object.entries(BS)) f[`bs_${k}`] = blend ? Math.abs((blend[l] ?? NaN) - (blend[r] ?? NaN)) : NaN;
  return { ...(f as Record<FaceFeature, number>), yaw, roll };
}

// ---- Quality guard ----------------------------------------------------------------------------------------------

export type FaceIssue = "no_face" | "multi_face" | "face_out_of_frame" | "turn_head" | "tilt_head" | "too_dark" | "blurry";
export interface FaceQualityInput { face: FaceObs | null; brightness?: number; sharpness?: number }

/** Thresholds chosen so ordinary webcams indoors pass; documented in the model card. */
export const FACE_QUALITY = { yawMax: 0.25, rollMaxDeg: 12, minBrightness: 0.22, minSharpness: 0.012, margin: 0.01 };

/** Returns the most useful single hint (or null when the frame is good enough to measure). */
export function faceQuality({ face, brightness, sharpness }: FaceQualityInput): FaceIssue | null {
  if (!face) return "no_face";
  if (face.count > 1) return "multi_face";
  if (face.points.some(([x, y]) => x < FACE_QUALITY.margin || x > 1 - FACE_QUALITY.margin || y < FACE_QUALITY.margin || y > 1 - FACE_QUALITY.margin)) return "face_out_of_frame";
  if (brightness !== undefined && brightness < FACE_QUALITY.minBrightness) return "too_dark";
  const { yaw, roll } = alignFace(face.points, face.aspect);
  if (Math.abs(yaw) > FACE_QUALITY.yawMax) return "turn_head";
  if (Math.abs(roll) > FACE_QUALITY.rollMaxDeg) return "tilt_head";
  if (sharpness !== undefined && sharpness < FACE_QUALITY.minSharpness) return "blurry";
  return null;
}

/** Mean luminance (0..1) and a Laplacian-variance sharpness from a small grayscale image (e.g. 64×64 RGBA pixels). */
export function imageStats(rgba: ArrayLike<number>, w: number, h: number): { brightness: number; sharpness: number } {
  const g = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) { const v = (0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!) / 255; g[i] = v; sum += v; }
  let lsum = 0, lsq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const l = g[i - 1]! + g[i + 1]! + g[i - w]! + g[i + w]! - 4 * g[i]!;
    lsum += l; lsq += l * l; n++;
  }
  const mean = lsum / n;
  return { brightness: sum / (w * h), sharpness: Math.sqrt(Math.max(0, lsq / n - mean * mean)) };
}

// ---- Personal baseline & change ---------------------------------------------------------------------------------

export const EXPRESSIONS = ["neutral", "brows", "eyes", "smile", "cheeks", "pucker"] as const;
export type Expression = (typeof EXPRESSIONS)[number];
/** Features that carry the signal (BM-FACE-1 per-feature AUC ≥ 0.7): mouth corners, eyes, frown/cheek blendshapes. */
export const KEY_FEATURES: readonly FaceFeature[] = ["mouth_v", "eye", "bs_frown", "bs_cheek", "brow"];

export type Capture = Partial<Record<FaceFeature, number>>;
/** A person's baseline: for each expression, the captures from earlier checks (typically one per check day). */
export type FaceBaseline = Partial<Record<Expression, Capture[]>>;

/** Median of a capture window (robust to a blink or a twitch). */
export function summariseCapture(frames: FaceFeatures[]): Capture {
  const out: Capture = {};
  for (const k of FACE_FEATURES) {
    const v = frames.map((f) => f[k]).filter(Number.isFinite).sort((a, b) => a - b);
    if (v.length) out[k] = v[Math.floor(v.length / 2)]!;
  }
  return out;
}

export interface ChangeResult {
  level: "first" | "similar" | "different" | "much_different";
  /** Largest standardised change and where it was (for the therapist's explanation). */
  maxZ: number;
  drivers: { expression: Expression; feature: FaceFeature; z: number; delta: number }[];
  baselineChecks: number;
}

/**
 * Change from the person's own baseline. Uncertainty is explicit: the spread floor is larger when the baseline has few
 * checks (a single earlier check cannot show natural day-to-day variation). Conservative by design: "much different"
 * needs a large change (z ≥ 4 and ≥ 0.06 IOD for landmark features) in at least two expressions.
 */
export function compareToBaseline(current: Partial<Record<Expression, Capture>>, baseline: FaceBaseline): ChangeResult {
  const drivers: ChangeResult["drivers"] = [];
  let checks = 0;
  for (const ex of EXPRESSIONS) {
    const hist = baseline[ex] ?? [];
    checks = Math.max(checks, hist.length);
    const cur = current[ex];
    if (!cur || hist.length === 0) continue;
    for (const k of KEY_FEATURES) {
      const vals = hist.map((h) => h[k]).filter((v): v is number => v !== undefined && Number.isFinite(v));
      const v = cur[k];
      if (!vals.length || v === undefined || !Number.isFinite(v)) continue;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1)) : 0;
      // Measurement noise floor: MediaPipe landmark jitter ≈ 0.01 IOD; blendshapes ≈ 0.04.
      const floor = k.startsWith("bs_") ? 0.04 : 0.012;
      const spread = Math.max(sd, floor * (1 + 2 / vals.length)); // fewer checks → wider band (more uncertain)
      const delta = v - mean; // asymmetry is non-negative: only increases matter
      drivers.push({ expression: ex, feature: k, z: delta / spread, delta });
    }
  }
  drivers.sort((a, b) => b.z - a.z);
  if (checks === 0) return { level: "first", maxZ: 0, drivers: [], baselineChecks: 0 };
  // A visible mouth droop is ≈ 5 mm ≈ 0.08 IOD; require ≥ 0.06 IOD and z ≥ 4, in at least two expressions.
  const big = (d: (typeof drivers)[number]) => d.z >= 4 && (d.feature.startsWith("bs_") ? d.delta >= 0.15 : d.delta >= 0.06);
  const bigExpr = new Set(drivers.filter(big).map((d) => d.expression));
  const maxZ = drivers[0]?.z ?? 0;
  const level = bigExpr.size >= 2 ? "much_different" : maxZ >= 3 ? "different" : "similar";
  return { level, maxZ, drivers: drivers.slice(0, 5), baselineChecks: checks };
}

// ---- Face exercises with a symmetry meter -----------------------------------------------------------------------

export interface FaceMove { id: string; version: number; left: string[]; right: string[]; rep: RepConfig }
/** Lateralised blendshapes per movement; the symmetry meter compares the weaker side with the healthier side. */
export const FACE_MOVES: Record<string, FaceMove> = {
  face_smile: { id: "face_smile", version: 2, left: ["mouthSmileLeft"], right: ["mouthSmileRight"], rep: { enter: 0.75, exit: 0.3, start: 0.2, dwellMs: 600, gapMs: 1500 } },
  face_eyebrows: { id: "face_eyebrows", version: 2, left: ["browOuterUpLeft"], right: ["browOuterUpRight"], rep: { enter: 0.75, exit: 0.3, start: 0.2, dwellMs: 600, gapMs: 1500 } },
  face_close_eyes: { id: "face_close_eyes", version: 2, left: ["eyeBlinkLeft", "eyeSquintLeft"], right: ["eyeBlinkRight", "eyeSquintRight"], rep: { enter: 0.75, exit: 0.3, start: 0.2, dwellMs: 800, gapMs: 1500 } },
  face_puff_cheeks: { id: "face_puff_cheeks", version: 2, left: ["cheekPuff"], right: ["cheekPuff"], rep: { enter: 0.75, exit: 0.3, start: 0.2, dwellMs: 1500, gapMs: 1500 } },
  face_lips_side: { id: "face_lips_side", version: 1, left: ["mouthLeft"], right: ["mouthRight"], rep: { enter: 0.7, exit: 0.3, start: 0.2, dwellMs: 500, gapMs: 1500 } },
};

const avg = (b: Record<string, number>, keys: string[]) => keys.reduce((s, k) => s + (b[k] ?? 0), 0) / keys.length;

export interface FaceRepState { amount: number; progress: number; symmetry: number; reps: number; event: RepEvent | null; repSymmetry: number | null }

/**
 * Generic face exercise: `amount` = mean activation of both sides, calibrated to 0..1; symmetry = weaker side ÷ the
 * healthier side's activation (1 = even). `affected` names the weaker side if known (else the weaker side per frame).
 * For "lips to the side" the movement alternates sides; it counts toward the side being trained.
 */
export class FaceExerciseRunner {
  private reps: RepCounter;
  private symSamples: number[] = [];
  constructor(private move: FaceMove, private cal: { rest: number; target: number }, private affected: "left" | "right" | null = null) {
    this.reps = new RepCounter(move.rep);
  }
  push(blend: Record<string, number> | null, tMs: number): FaceRepState {
    if (!blend) return { amount: NaN, progress: NaN, symmetry: NaN, reps: this.reps.count, event: this.reps.push(NaN, tMs), repSymmetry: null };
    const l = avg(blend, this.move.left), r = avg(blend, this.move.right);
    const lateral = this.move.id === "face_lips_side";
    const amount = lateral ? (this.affected === "left" ? l : this.affected === "right" ? r : Math.max(l, r)) : (l + r) / 2;
    const progress = (amount - this.cal.rest) / Math.max(1e-6, this.cal.target - this.cal.rest);
    const weak = this.affected === "left" ? l : this.affected === "right" ? r : Math.min(l, r);
    const strong = this.affected === "left" ? r : this.affected === "right" ? l : Math.max(l, r);
    const symmetry = lateral || this.move.left[0] === this.move.right[0] ? NaN : strong > 0.05 ? Math.min(1.5, weak / strong) : NaN;
    if (Number.isFinite(symmetry) && progress >= this.move.rep.start) this.symSamples.push(symmetry);
    const event = this.reps.push(progress, tMs);
    let repSymmetry: number | null = null;
    if (event && event.type !== "aborted") {
      const s = this.symSamples.sort((a, b) => a - b);
      repSymmetry = s.length ? s[Math.floor(s.length / 2)]! : null;
      this.symSamples = [];
    }
    return { amount, progress, symmetry, reps: this.reps.count, event, repSymmetry };
  }
}
