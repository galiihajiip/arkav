/**
 * M11 personal models. The first block reproduces BM-PERS (webcam, the 491 upper-limb exercise clips) with the app's own
 * training code and must land within 0.01 AUC of the scikit-learn reference exported by ml/bench/export_pers_fixture.py.
 * The rest covers the loop: training from labelled reps, blending with the population prior, abstaining (uncertain and
 * unfamiliar), explanations, review order and drift.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  auc, canTrainFrom, clipRecord, drift, explain, FEATURE_NAMES, hasClipFeatures, labelTarget, PersonalModel, POPULATION_PRIORS,
  priorFor, repVector, reviewOrder, trainPersonal, type LabelledRep,
} from "../src";

interface Fixture {
  features: string[];
  rows: [number, string, number, ...(number | null)[]][];
  reference: Record<string, { n: number; subjects: number; personal_auc: number; personal_coverage: number; pop_auc: number }>;
}
const fx = JSON.parse(gunzipSync(readFileSync(new URL("./fixtures/bm_pers_webcam.json.gz", import.meta.url))).toString()) as Fixture;
const vec = (r: Fixture["rows"][number]) => (r.slice(3) as (number | null)[]).map((v) => (v === null ? NaN : v));

describe("BM-PERS (webcam) reproduced with the app's PersonalModel", () => {
  it("uses the same 14 features as the live engine", () => expect(fx.features).toEqual([...FEATURE_NAMES]));
  const results: Record<string, { personal: number; pop: number; blend: number; coverage: number; abstain: number; accScored: number; accAll: number }> = {};
  for (const [ex, ref] of Object.entries(fx.reference)) {
    it(`${ex}: personal and population AUC match scikit-learn (±0.01); personal beats population`, () => {
      const rows = fx.rows.filter((r) => r[1] === ex);
      const subjects = [...new Set(rows.map((r) => r[0]))];
      const yP: number[] = [], sP: number[] = [], yQ: number[] = [], sQ: number[] = [], yB: number[] = [], sB: number[] = [];
      let abst = 0, scored = 0, right = 0, rightAll = 0;
      for (const s of subjects) {
        const own = rows.filter((r) => r[0] === s), other = rows.filter((r) => r[0] !== s);
        const pop = PersonalModel.fit(FEATURE_NAMES, other.map(vec), other.map((r) => r[2]));
        for (const r of own) { yQ.push(r[2]); sQ.push(pop.probability(vec(r))); }
        own.forEach((r, i) => {
          const tr = own.filter((_, j) => j !== i);
          if (!PersonalModel.canTrain(tr.map((t) => t[2]))) return;
          const m = PersonalModel.fit(FEATURE_NAMES, tr.map(vec), tr.map((t) => t[2]));
          yP.push(r[2]); sP.push(m.probability(vec(r)));
          // The app's blend: same personal model, plus the population prior fitted without this subject.
          const reps: LabelledRep[] = tr.map((t, k) => ({ id: String(k), label: t[2] ? "complete" : "incomplete",
            features: Object.fromEntries(FEATURE_NAMES.map((f, j) => [`cf_${f}`, vec(t)[j]])) }));
          const b = PersonalModel.fromJSON(trainPersonal(ex, reps, { prior: priorFor(ex) ? pop.toJSON() : null }).model);
          const v = b.verdict(vec(r));
          if (v.kind === "abstain") abst++;
          else { scored++; if ((v.pComplete >= 0.5 ? 1 : 0) === r[2]) right++; }
          if ((m.probability(vec(r)) >= 0.5 ? 1 : 0) === r[2]) rightAll++;
          yB.push(r[2]); sB.push(v.pComplete);
        });
      }
      const personal = auc(yP, sP), pop = auc(yQ, sQ), blend = auc(yB, sB);
      results[ex] = { personal, pop, blend, coverage: yP.length / rows.length, abstain: abst / yB.length,
        accScored: right / scored, accAll: rightAll / yP.length };
      expect(personal).toBeCloseTo(ref.personal_auc, 1);
      expect(Math.abs(personal - ref.personal_auc)).toBeLessThan(0.01);
      expect(Math.abs(pop - ref.pop_auc)).toBeLessThan(0.01);
      expect(yP.length / rows.length).toBeCloseTo(ref.personal_coverage, 3);
      expect(personal).toBeGreaterThan(pop);
      expect(blend).toBeGreaterThan(0.9);
      expect(right / scored).toBeGreaterThanOrEqual(rightAll / yP.length); // abstaining removes errors, not just reps
    });
  }
  it("prints the reproduced table", () => {
    // Shown in the test log and copied into BENCHMARK_REPORT §13.
    console.info("BM-PERS webcam (app code)", JSON.stringify(results));
    expect(Object.keys(results).length).toBe(4);
  });
});

/** Synthetic patient: well-done reps have a bigger range in two features; incomplete ones are smaller. */
function patient(n: number, seed = 1, shift = 0): LabelledRep[] {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  return Array.from({ length: n }, (_, i) => {
    const good = i % 2 === 0;
    const base = Object.fromEntries(FEATURE_NAMES.map((f) => [f, 1 + r() * 0.2 + shift]));
    base.open_rng = (good ? 1.6 : 0.8) + r() * 0.2 + shift;
    base.open_max = (good ? 2.1 : 1.5) + r() * 0.2 + shift;
    return { id: `rep${i}`, label: good ? "complete" : i % 4 === 1 ? "incomplete" : "compensation", features: clipRecord(base) };
  });
}

describe("personal-model loop", () => {
  it("stores and reads clip features with the cf_ prefix", () => {
    const rec = clipRecord({ open_rng: 1.23456, elbow_rng: NaN } as Record<string, number>);
    expect(rec).toEqual({ cf_open_rng: 1.235 });
    expect(repVector(rec)[FEATURE_NAMES.indexOf("open_rng")]).toBe(1.235);
    expect(hasClipFeatures({ rom: 1 })).toBe(false);
    expect(labelTarget("compensation")).toBe(0);
  });
  it("needs two of each class with features", () => {
    expect(canTrainFrom(patient(3))).toBe(false);
    expect(canTrainFrom(patient(4))).toBe(true);
    expect(() => trainPersonal("open_hand", patient(3))).toThrow();
  });
  it("trains, blends with the shipped prior, and estimates itself on the patient's own reps", () => {
    const { model, metrics } = trainPersonal("lift_object", patient(12));
    expect(model.prior).toBeDefined();
    expect(metrics.alpha).toBeCloseTo(12 / 20, 3);
    expect(metrics.loo_auc).toBeGreaterThan(0.8); // the population prior (fitted on other people) costs a little on a synthetic patient
    expect(metrics.n).toBe(12);
    expect(model.train!.ids).toHaveLength(12);
    // JSON round trip (what the API stores) keeps the judgement.
    const x = repVector(patient(12)[0]!.features);
    expect(PersonalModel.fromJSON(JSON.parse(JSON.stringify(model))).probability(x)).toBeCloseTo(PersonalModel.fromJSON(model).probability(x), 10);
    expect(POPULATION_PRIORS.lift_object).toBeDefined();
    expect(priorFor("lift_object")).not.toBeNull();
    expect(priorFor("open_hand")).toBeNull(); // its population model did not generalise (AUC 0.67)
    expect(trainPersonal("flex_elbow", patient(8)).model.prior).toBeUndefined(); // no prior for exercises outside the dataset
  });
  it("abstains as unfamiliar far from the training reps, as uncertain near the boundary", () => {
    const { model } = trainPersonal("flex_elbow", patient(12));
    const pm = PersonalModel.fromJSON(model);
    const far = repVector(clipRecord(Object.fromEntries(FEATURE_NAMES.map((f) => [f, 50]))));
    expect(pm.verdict(far)).toMatchObject({ kind: "abstain", reason: "unfamiliar" });
    const mid = repVector(clipRecord({ ...Object.fromEntries(FEATURE_NAMES.map((f) => [f, 1])), open_rng: 1.2, open_max: 1.8 }));
    expect(pm.verdict(mid)).toMatchObject({ kind: "abstain", reason: "uncertain" });
    expect(pm.verdict(repVector(patient(12)[0]!.features)).kind).toBe("score");
  });
  it("explains a judgement with its nearest labelled reps and the features that mattered", () => {
    const reps = patient(12);
    const { model } = trainPersonal("flex_elbow", reps);
    const e = explain(model, repVector(reps[2]!.features));
    expect(e.nearest[0]!.id).toBe("rep2");
    expect(e.nearest[0]!.distance).toBe(0);
    expect(["open_rng", "open_max"]).toContain(e.top[0]!.feature);
  });
  it("orders unlabelled reps for review: abstained and closest to 50% first", () => {
    const order = reviewOrder([
      { id: "a", pComplete: 0.9, abstained: false, labelled: false },
      { id: "b", pComplete: 0.55, abstained: true, labelled: false },
      { id: "c", pComplete: 0.45, abstained: false, labelled: false },
      { id: "d", pComplete: 0.5, abstained: true, labelled: true },
    ]);
    expect(order.map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
  it("flags drift when the movement changes, not when it stays the same", () => {
    const { model } = trainPersonal("flex_elbow", patient(12));
    const same = patient(10, 7).map((r) => ({ x: repVector(r.features) }));
    expect(drift(model, same)).toMatchObject({ status: "stable" });
    const bigger = patient(10, 7, 3).map((r) => ({ x: repVector(r.features) }));
    expect(drift(model, bigger).status).toBe("shifted");
    expect(drift(model, same.slice(0, 3)).status).toBe("too_few");
  });
});
