/** Pure: turn one finished exercise into the API's offline-sync payload (ADR-0009). Tested in tests/record.test.ts. */
import type { Schemas } from "@regain/api-client";
import type { Calibration, ExerciseDefinition, Framing, Side } from "@regain/vision";

export interface RecordedRep {
  idx: number;
  outcome: "rep" | "partial" | "aborted";
  startMs: number;
  endMs: number;
  peak: number | null;
  score: number | null;
  abstained?: boolean;
  /** Movement metrics for the therapist (rom, hold_ms, ldlj, tremor, touched_finger…). */
  features?: Record<string, number>;
}

const QUALITY_FLAGS = new Set(["no_hand", "no_body", "low_visibility", "out_of_frame"]);
const finite = (x: number | null | undefined) => (x !== null && x !== undefined && Number.isFinite(x) ? x : null);
const ms = (x: number) => Math.max(0, Math.min(86_400_000, Math.round(x)));

export function buildSyncBody(r: {
  sessionId: string; calibrationId: string; def: ExerciseDefinition; side: Side; framing: Framing;
  startedAt: Date; endedAt: Date; calibration: Calibration; reps: RecordedRep[]; quality: Record<string, number>;
  device: { delegate: "GPU" | "CPU" | null; fps: number; inferMs: number }; appVersion?: string;
  summary?: Record<string, number | string>;
  trace?: Schemas["TraceIn"] | null;
}): Schemas["SyncIn"] {
  const lo = Math.min(r.calibration.rest, r.calibration.target);
  const hi = Math.max(r.calibration.rest, r.calibration.target);
  const flags = Object.keys(r.quality).filter((k) => QUALITY_FLAGS.has(k)) as Schemas["RepIn"]["quality_flags"];
  const count = (o: RecordedRep["outcome"]) => r.reps.filter((x) => x.outcome === o).length;
  const startedAt = r.startedAt.toISOString();
  const endedAt = r.endedAt.toISOString();
  return {
    calibrations: hi > lo ? [{
      id: r.calibrationId, exercise_slug: r.def.id, side: r.side, kind: "range", framing: r.framing,
      values: { lo, hi, rest: r.calibration.rest, target: r.calibration.target }, recorded_at: startedAt,
    }] : [],
    sessions: [{
      id: r.sessionId, started_at: startedAt, ended_at: endedAt, client_updated_at: endedAt,
      device: { delegate: r.device.delegate, fps: r.device.fps, infer_ms: r.device.inferMs, app_version: r.appVersion ?? "web" },
      model_versions: { tasks_vision: "1.3.0", exercise: `${r.def.id}@${r.def.version ?? 1}` },
      attempts: [{
        id: crypto.randomUUID(), exercise_slug: r.def.id, exercise_version: r.def.version ?? 1, side: r.side, framing: r.framing,
        started_at: startedAt, ended_at: endedAt, calibration_id: hi > lo ? r.calibrationId : null,
        reps_completed: count("rep"), reps_partial: count("partial"), reps_aborted: count("aborted"),
        summary: { quality_frames: r.quality, ...(r.summary ?? {}) },
        ...(r.trace ? { trace: r.trace } : {}),
        reps: r.reps.slice(0, 500).map((x, i) => ({
          id: crypto.randomUUID(), idx: i, outcome: x.outcome, started_ms: ms(x.startMs), ended_ms: Math.max(ms(x.startMs), ms(x.endMs)),
          peak: finite(x.peak), personal_score: x.score === null ? null : Math.max(0, Math.min(1, x.score)),
          abstained: x.abstained ?? false, features: x.features ?? {}, quality_flags: i === 0 ? flags : [],
        })),
      }],
    }],
  };
}
