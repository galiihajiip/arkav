/**
 * Personal repetition-quality model (M11): standardised, class-balanced, L2-regularised logistic regression trained in
 * the browser on a patient's therapist-labelled repetitions. Mirrors the benchmark's sklearn pipeline
 * (StandardScaler + LogisticRegression(C=0.5, class_weight="balanced")). Abstains when the probability is inside
 * an uncertainty band, so uncertain reps go to the therapist instead of receiving a guessed score.
 */
export interface PersonalModelJSON {
  features: string[]; median: number[]; mean: number[]; std: number[]; w: number[]; b: number; abstain: number; n: [number, number];
  /**
   * M11 loop (personalLoop.ts), all optional so older models still load:
   * - prior + alpha: a population model blended in logit space, z = alpha·z_personal + (1 − alpha)·z_prior;
   * - oodZ: abstain as "unfamiliar" when a repetition's RMS standardised distance from the training data exceeds this;
   * - train: the standardised training repetitions (for nearest-example explanations and drift).
   */
  prior?: { median: number[]; mean: number[]; std: number[]; w: number[]; b: number; source?: string };
  alpha?: number;
  oodZ?: number;
  train?: { z: number[][]; y: number[]; ids: string[] };
}

export type AbstainReason = "uncertain" | "unfamiliar";
export type Verdict = { kind: "score"; pComplete: number } | { kind: "abstain"; pComplete: number; reason?: AbstainReason };
/** What the live runner needs from a model (PersonalModel or a test double). */
export interface RepJudge { verdict(x: readonly number[]): Verdict }

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export class PersonalModel {
  private constructor(private m: PersonalModelJSON) {}

  static canTrain(y: readonly number[]): boolean {
    return y.filter((v) => v === 1).length >= 2 && y.filter((v) => v === 0).length >= 2;
  }

  /** Fit with Newton–Raphson (IRLS); tiny feature counts make this exact and fast. */
  static fit(features: readonly string[], X: readonly number[][], y: readonly number[], opts: { C?: number; abstain?: number; weights?: readonly number[] } = {}): PersonalModel {
    if (!PersonalModel.canTrain(y)) throw new Error("need at least 2 complete and 2 incomplete labelled repetitions");
    const C = opts.C ?? 0.5;
    const d = features.length;
    const n = X.length;
    // Impute non-finite values with the column median, then standardise.
    const col = (j: number) => X.map((r) => r[j]!).filter(Number.isFinite).sort((a, b) => a - b);
    const med = Array.from({ length: d }, (_, j) => { const c = col(j); return c.length ? c[Math.floor((c.length - 1) / 2)]! : 0; });
    const Xi = X.map((r) => r.map((v, j) => (Number.isFinite(v) ? v : med[j]!)));
    const mean = Array.from({ length: d }, (_, j) => Xi.reduce((s, r) => s + r[j]!, 0) / n);
    const std = Array.from({ length: d }, (_, j) => Math.sqrt(Xi.reduce((s, r) => s + (r[j]! - mean[j]!) ** 2, 0) / n) || 1);
    const Z = Xi.map((r) => r.map((v, j) => (v - mean[j]!) / std[j]!));
    const n1 = y.filter((v) => v === 1).length, n0 = n - n1;
    const sw = y.map((v, i) => (v === 1 ? n / (2 * n1) : n / (2 * n0)) * (opts.weights?.[i] ?? 1)); // class_weight="balanced"
    let w = new Array(d).fill(0) as number[];
    let b = 0;
    for (let it = 0; it < 50; it++) {
      // Gradient and Hessian of: sum_i sw_i * logloss + ||w||² / (2C)   (sklearn's objective)
      const g = new Array(d + 1).fill(0) as number[];
      const H = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0) as number[]);
      for (let i = 0; i < n; i++) {
        const zi = [...Z[i]!, 1];
        const p = sigmoid(zi.reduce((s, v, j) => s + v * (j < d ? w[j]! : b), 0));
        const r = sw[i]! * (p - y[i]!);
        const q = sw[i]! * p * (1 - p);
        for (let a = 0; a <= d; a++) { g[a]! += r * zi[a]!; for (let c = 0; c <= d; c++) H[a]![c]! += q * zi[a]! * zi[c]!; }
      }
      for (let a = 0; a < d; a++) { g[a]! += w[a]! / C; H[a]![a]! += 1 / C; }
      const step = solve(H, g);
      w = w.map((v, j) => v - step[j]!);
      b -= step[d]!;
      if (Math.max(...step.map(Math.abs)) < 1e-8) break;
    }
    return new PersonalModel({ features: [...features], median: med, mean, std, w, b, abstain: opts.abstain ?? 0.15, n: [n0, n1] });
  }

  static fromJSON(j: PersonalModelJSON) { return new PersonalModel(j); }
  toJSON(): PersonalModelJSON { return this.m; }

  /** Standardised features (imputed exactly as in training: column median). */
  standardise(x: readonly number[]): number[] {
    return x.map((v, j) => ((Number.isFinite(v) ? v : this.m.median[j]!) - this.m.mean[j]!) / this.m.std[j]!);
  }

  /** Personal-model logit only (no prior). */
  personalLogit(x: readonly number[]): number {
    return this.standardise(x).reduce((s, z, j) => s + z * this.m.w[j]!, this.m.b);
  }

  probability(x: readonly number[]): number {
    const zp = this.personalLogit(x);
    const pr = this.m.prior, a = this.m.alpha;
    if (!pr || a === undefined || a >= 1) return sigmoid(zp);
    const zq = x.reduce((s, v, j) => s + (((Number.isFinite(v) ? v : pr.median[j]!) - pr.mean[j]!) / pr.std[j]!) * pr.w[j]!, pr.b);
    return sigmoid(a * zp + (1 - a) * zq);
  }

  /** RMS standardised distance of a repetition from the training mean (features with spread only). */
  distance(x: readonly number[]): number {
    // A feature with no spread in training gets exactly w = 0 (zero gradient + L2), so it is left out here.
    const z = this.standardise(x).filter((_, j) => this.m.w[j]! !== 0);
    return z.length ? Math.sqrt(z.reduce((s, v) => s + v * v, 0) / z.length) : 0;
  }

  verdict(x: readonly number[]): Verdict {
    const p = this.probability(x);
    if (this.m.oodZ !== undefined && this.distance(x) > this.m.oodZ) return { kind: "abstain", pComplete: p, reason: "unfamiliar" };
    return Math.abs(p - 0.5) < this.m.abstain ? { kind: "abstain", pComplete: p, reason: "uncertain" } : { kind: "score", pComplete: p };
  }
}

/** Solve A x = b by Gaussian elimination with partial pivoting (A is small and positive definite). */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    [M[c], M[p]] = [M[p]!, M[c]!];
    const piv = M[c]![c]! || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / piv;
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  return M.map((r, i) => r[n]! / (r[i]! || 1e-12));
}
