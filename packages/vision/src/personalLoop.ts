/**
 * M11 therapist-in-the-loop personal models (ADR-0016): turn therapist-labelled repetitions into a versioned per-patient
 * model, estimate how well it works on this patient (leave-one-out), explain a judgement (nearest labelled repetitions
 * and the features that pushed it), choose which uncertain repetitions the therapist should look at first, and notice
 * when the patient's movement has drifted away from what the model was trained on.
 *
 * Pure and deterministic: runs the same in the browser, the worker and the tests.
 */
import { FEATURE_NAMES } from "./clipFeatures";
import { PersonalModel, type PersonalModelJSON } from "./personal";
import { POPULATION_PRIOR_AUC, POPULATION_PRIORS, POPULATION_PRIOR_SOURCE } from "./popPriors";

export type RepLabel = "complete" | "incomplete" | "compensation";
/** The model is binary: a well-done repetition vs anything the therapist wants to see less of. */
export const labelTarget = (l: RepLabel): 0 | 1 => (l === "complete" ? 1 : 0);
/** Rep features are stored with this prefix (rep.features.cf_elbow_rng …) next to the therapist-facing metrics. */
export const CF_PREFIX = "cf_";

/** Store the runner's kinematic features in a rep's feature record (4 significant digits, non-finite dropped). */
export function clipRecord(clip: Record<string, number> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!clip) return out;
  for (const k of FEATURE_NAMES) {
    const v = clip[k];
    if (v !== undefined && Number.isFinite(v)) out[CF_PREFIX + k] = Number(v.toPrecision(4));
  }
  return out;
}

/** Feature vector (FEATURE_NAMES order) from a stored rep's features; NaN where missing (imputed by the model). */
export function repVector(features: Record<string, unknown> | null | undefined): number[] {
  return FEATURE_NAMES.map((k) => {
    const v = features?.[CF_PREFIX + k];
    return typeof v === "number" && Number.isFinite(v) ? v : NaN;
  });
}
export const hasClipFeatures = (features: Record<string, unknown> | null | undefined) => repVector(features).some(Number.isFinite);

export interface LabelledRep { id: string; label: RepLabel; features: Record<string, unknown> | null }

export interface TrainOptions {
  /** Population prior for this exercise (default: the shipped one, if any). `null` disables blending. */
  prior?: PersonalModelJSON | null;
  /** Prior weight halves when the patient has this many labelled repetitions (alpha = n / (n + kappa)). */
  kappa?: number;
  /** Abstain band around 0.5. */
  abstain?: number;
  /** Abstain as "unfamiliar" beyond this RMS standardised distance from the training repetitions. */
  oodZ?: number;
  /** Keep at most this many (most recent) labelled repetitions. */
  maxReps?: number;
}

export interface TrainMetrics {
  n: number; n_complete: number; n_other: number;
  /** Leave-one-out estimates on this patient's own labelled repetitions (null when too few). */
  loo_auc: number | null; loo_accuracy: number | null; loo_abstain_rate: number | null; loo_coverage: number;
  alpha: number; prior: string | null; trained_at: string;
}

export interface TrainResult { model: PersonalModelJSON; metrics: TrainMetrics }

export const MIN_PER_CLASS = 2;
export const RECOMMENDED_REPS = 10;

export function canTrainFrom(reps: readonly LabelledRep[]): boolean {
  const usable = reps.filter((r) => hasClipFeatures(r.features));
  return PersonalModel.canTrain(usable.map((r) => labelTarget(r.label)));
}

/** BM-PERS: blending helped where the population model generalised (lift_object, 0.80) and hurt where it did not
 * (open_hand, 0.67 → blend 0.95 vs personal 0.99), so a prior is used only from this cross-person AUC up. */
export const MIN_PRIOR_AUC = 0.75;
export function priorFor(exercise: string): PersonalModelJSON | null {
  return (POPULATION_PRIOR_AUC[exercise] ?? 0) >= MIN_PRIOR_AUC ? POPULATION_PRIORS[exercise] ?? null : null;
}

function build(X: number[][], y: number[], ids: string[], o: Required<Omit<TrainOptions, "prior">> & { prior: PersonalModelJSON | null }): PersonalModelJSON {
  const m = PersonalModel.fit(FEATURE_NAMES, X, y, { abstain: o.abstain }).toJSON();
  const n = y.length;
  const json: PersonalModelJSON = { ...m, oodZ: o.oodZ };
  if (o.prior) {
    json.prior = { median: o.prior.median, mean: o.prior.mean, std: o.prior.std, w: o.prior.w, b: o.prior.b, source: POPULATION_PRIOR_SOURCE };
    json.alpha = round(n / (n + o.kappa), 4);
  }
  const pm = PersonalModel.fromJSON(json);
  json.train = { z: X.map((x) => pm.standardise(x).map((v) => round(v, 3))), y: [...y], ids: [...ids] };
  return json;
}

/** Train a personal model from labelled repetitions and estimate its accuracy on them (leave-one-out). */
export function trainPersonal(exercise: string, reps: readonly LabelledRep[], opts: TrainOptions = {}): TrainResult {
  const o = {
    prior: opts.prior === undefined ? priorFor(exercise) : opts.prior,
    kappa: opts.kappa ?? 8, abstain: opts.abstain ?? 0.15, oodZ: opts.oodZ ?? 4, maxReps: opts.maxReps ?? 200,
  };
  const usable = reps.filter((r) => hasClipFeatures(r.features)).slice(-o.maxReps);
  const X = usable.map((r) => repVector(r.features));
  const y = usable.map((r) => labelTarget(r.label));
  if (!PersonalModel.canTrain(y)) throw new Error(`need at least ${MIN_PER_CLASS} well-done and ${MIN_PER_CLASS} other labelled repetitions`);
  const model = build(X, y, usable.map((r) => r.id), o);

  // Leave-one-out on the patient's own repetitions: what the therapist can expect on the next one.
  const p: number[] = [], yy: number[] = [];
  let abst = 0, correct = 0, scored = 0;
  for (let i = 0; i < X.length; i++) {
    const tr = y.filter((_, j) => j !== i);
    if (!PersonalModel.canTrain(tr)) continue;
    const m = PersonalModel.fromJSON(build(X.filter((_, j) => j !== i), tr, [], { ...o }));
    const v = m.verdict(X[i]!);
    p.push(v.pComplete); yy.push(y[i]!);
    if (v.kind === "abstain") abst++;
    else { scored++; if ((v.pComplete >= 0.5 ? 1 : 0) === y[i]) correct++; }
  }
  const n1 = y.filter((v) => v === 1).length;
  return {
    model,
    metrics: {
      n: y.length, n_complete: n1, n_other: y.length - n1,
      loo_auc: yy.length >= 4 && new Set(yy).size === 2 ? round(auc(yy, p), 3) : null,
      loo_accuracy: scored ? round(correct / scored, 3) : null,
      loo_abstain_rate: yy.length ? round(abst / yy.length, 3) : null,
      loo_coverage: round(yy.length / y.length, 3),
      alpha: model.alpha ?? 1, prior: model.prior ? POPULATION_PRIOR_SOURCE : null, trained_at: new Date().toISOString(),
    },
  };
}

export interface Explanation {
  /** Features that pushed the personal model most (signed logit contribution: + towards "well done"). */
  top: { feature: string; contribution: number; z: number }[];
  /** The closest labelled repetitions in the training set. */
  nearest: { id: string; y: number; distance: number }[];
  distance: number;
}

/** Why a repetition was judged the way it was. */
export function explain(model: PersonalModelJSON, x: readonly number[], k = 3): Explanation {
  const pm = PersonalModel.fromJSON(model);
  const z = pm.standardise(x);
  const top = z.map((v, j) => ({ feature: model.features[j]!, contribution: round(v * model.w[j]!, 3), z: round(v, 2) }))
    .filter((c, j) => model.w[j] !== 0 && c.contribution !== 0)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).slice(0, k);
  const active = model.w.map((w) => w !== 0);
  const nearest = (model.train?.z ?? []).map((tz, i) => ({
    id: model.train!.ids[i] ?? String(i), y: model.train!.y[i]!,
    distance: round(Math.sqrt(tz.reduce((s, v, j) => s + (active[j] ? (v - z[j]!) ** 2 : 0), 0) / Math.max(1, active.filter(Boolean).length)), 3),
  })).sort((a, b) => a.distance - b.distance).slice(0, k);
  return { top, nearest, distance: round(pm.distance(x), 3) };
}

export interface ReviewCandidate { id: string; pComplete: number | null; abstained: boolean; labelled: boolean }
/** Active learning: unlabelled repetitions the model was least sure about come first (uncertainty sampling). */
export function reviewOrder<T extends ReviewCandidate>(reps: readonly T[]): T[] {
  return reps.filter((r) => !r.labelled)
    .map((r) => ({ r, u: r.pComplete === null ? 0 : Math.abs(r.pComplete - 0.5) - (r.abstained ? 1 : 0) }))
    .sort((a, b) => a.u - b.u).map((x) => x.r);
}

export interface DriftResult {
  status: "too_few" | "stable" | "shifted";
  n: number;
  /** Median RMS standardised distance of recent repetitions vs the same for the training repetitions. */
  shift: number; baseline: number;
  abstainRate: number;
  /** Which way the model reads the change (its mean probability of "well done" on the recent repetitions). */
  direction: "better" | "worse" | "unclear";
}

export const DRIFT_MIN_REPS = 8;

/** Has the patient's movement moved away from the calibration repetitions? Then the therapist should recalibrate. */
export function drift(model: PersonalModelJSON, recent: readonly { x: readonly number[]; abstained?: boolean }[]): DriftResult {
  const pm = PersonalModel.fromJSON(model);
  const active = model.w.map((w) => w !== 0);
  const rms = (z: readonly number[]) => {
    const a = z.filter((_, j) => active[j]);
    return a.length ? Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length) : 0;
  };
  const baseline = median((model.train?.z ?? []).map(rms));
  const n = recent.length;
  const shift = n ? median(recent.map((r) => pm.distance(r.x))) : 0;
  const abstainRate = n ? recent.filter((r) => r.abstained ?? pm.verdict(r.x).kind === "abstain").length / n : 0;
  const meanP = n ? recent.reduce((s, r) => s + pm.probability(r.x), 0) / n : 0.5;
  const status = n < DRIFT_MIN_REPS ? "too_few" : shift > Math.max(2, 1.6 * (baseline || 1)) || abstainRate >= 0.5 ? "shifted" : "stable";
  return {
    status, n, shift: round(shift, 2), baseline: round(baseline, 2), abstainRate: round(abstainRate, 2),
    direction: meanP > 0.65 ? "better" : meanP < 0.35 ? "worse" : "unclear",
  };
}

/** Rank-based AUC (ties count half). */
export function auc(y: readonly number[], s: readonly number[]): number {
  const pos = s.filter((_, i) => y[i] === 1), neg = s.filter((_, i) => y[i] !== 1);
  if (!pos.length || !neg.length) return NaN;
  let a = 0;
  for (const p of pos) for (const q of neg) a += p > q ? 1 : p === q ? 0.5 : 0;
  return a / (pos.length * neg.length);
}

function median(v: number[]): number {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
