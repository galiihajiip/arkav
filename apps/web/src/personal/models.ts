/**
 * M11 personal models on the web (ADR-0016): the patient's device loads the latest model per exercise and side (cached
 * for offline practice); the therapist's device trains a new version from the labelled repetitions and uploads it.
 * Training runs in the browser with the same code the offline benchmark test uses (packages/vision personalLoop.ts).
 */
import { api, unwrap, type Schemas } from "@regain/api-client";
import {
  drift, PersonalModel, repVector, trainPersonal, type DriftResult, type LabelledRep, type PersonalModelJSON, type Side,
  type TrainMetrics,
} from "@regain/vision";

export type RepRow = Schemas["RepRow"];
export type StoredModel = Schemas["PersonalModelOut"];

const cacheKey = (patientId: string, ex: string, side: Side) => `regain.pm.${patientId}.${ex}.${side}`;

/** Latest model for this exercise and side: from the server when online, else the copy cached on this device. */
export async function loadModel(patientId: string, ex: string, side: Side): Promise<{ model: PersonalModel; version: number } | null> {
  try {
    const all = unwrap(await api.GET("/api/v1/patients/{patient_id}/personal-models", { params: { path: { patient_id: patientId } } }));
    for (const m of all) localStorage.setItem(cacheKey(patientId, m.exercise_slug, m.side as Side), JSON.stringify({ v: m.version, m: m.model }));
    const hit = all.find((m) => m.exercise_slug === ex && m.side === side);
    if (!hit) { localStorage.removeItem(cacheKey(patientId, ex, side)); return null; }
    return { model: PersonalModel.fromJSON(hit.model as unknown as PersonalModelJSON), version: hit.version };
  } catch {
    const c = localStorage.getItem(cacheKey(patientId, ex, side));
    if (!c) return null;
    try {
      const { v, m } = JSON.parse(c) as { v: number; m: PersonalModelJSON };
      return { model: PersonalModel.fromJSON(m), version: v };
    } catch { return null; }
  }
}

export async function listReps(patientId: string, query: { exercise_slug?: string; side?: Side; labelled?: boolean; abstained?: boolean; limit?: number }) {
  return unwrap(await api.GET("/api/v1/patients/{patient_id}/reps", { params: { path: { patient_id: patientId }, query } }));
}

export async function listModels(patientId: string): Promise<StoredModel[]> {
  return unwrap(await api.GET("/api/v1/patients/{patient_id}/personal-models", { params: { path: { patient_id: patientId } } }));
}

/** Abstain bands the therapist can choose: how unsure the model may be before it stays silent. */
export const ABSTAIN_BANDS = { normal: 0.15, careful: 0.3 } as const;
export type Caution = keyof typeof ABSTAIN_BANDS;

/** Train from every labelled repetition of this exercise and side, and store it as a new version. */
export async function trainAndSave(patientId: string, ex: string, side: Side, caution: Caution = "normal"):
  Promise<{ version: number; metrics: TrainMetrics }> {
  const reps = await listReps(patientId, { exercise_slug: ex, side, labelled: true, limit: 500 });
  const labelled: LabelledRep[] = reps.filter((r) => r.label).reverse() // oldest first: training keeps the most recent
    .map((r) => ({ id: r.id, label: r.label!, features: r.features as Record<string, unknown> }));
  const { model, metrics } = trainPersonal(ex, labelled, { abstain: ABSTAIN_BANDS[caution], maxReps: 200 });
  const out = unwrap(await api.POST("/api/v1/patients/{patient_id}/personal-models", {
    params: { path: { patient_id: patientId } },
    body: { exercise_slug: ex, side, model: model as unknown as Record<string, unknown>, n_reps: metrics.n,
      metrics: { ...metrics, caution } as unknown as Record<string, unknown> },
  }));
  return { version: out.version, metrics };
}

/** Drift of the recent (unlabelled) practice from the model's training repetitions. */
export function driftOf(model: StoredModel, recent: readonly RepRow[]): DriftResult {
  const json = model.model as unknown as PersonalModelJSON;
  const after = new Date(model.created_at).getTime();
  const reps = recent.filter((r) => new Date(r.session_started_at).getTime() >= after && repVector(r.features).some(Number.isFinite));
  return drift(json, reps.map((r) => ({ x: repVector(r.features), abstained: r.abstained })));
}
