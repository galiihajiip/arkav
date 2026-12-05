/** Aggregate per-rep metrics into the words shown to the patient and the numbers kept for the therapist. */
import { smoothnessWord, tapRhythm, tremorWord, type RepMetrics } from "@regain/vision";

export interface RepRecord { outcome: "rep" | "partial" | "aborted"; endMs: number; metrics: RepMetrics | null }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

export function summarise(reps: RepRecord[], exercise: string) {
  const done = reps.filter((r) => r.outcome === "rep" && r.metrics);
  const m = (k: keyof RepMetrics) => mean(done.map((r) => r.metrics![k]).filter(Number.isFinite));
  const ldlj = m("ldlj"), tremor = m("tremor");
  const taps = exercise === "finger_tapping" ? tapRhythm(reps.filter((r) => r.outcome === "rep").map((r) => r.endMs)) : null;
  return {
    reps: reps.filter((r) => r.outcome === "rep").length,
    partials: reps.filter((r) => r.outcome === "partial").length,
    rom: m("rom"),
    holdMs: m("holdMs"),
    ldlj, tremor,
    smooth: smoothnessWord(ldlj),
    steady: tremorWord(tremor),
    tapRate: taps?.rate ?? NaN,
    tapCv: taps?.cv ?? NaN,
  };
}

/** Per-rep numbers sent to the server (`features`), rounded; NaN dropped (the API refuses non-finite values). */
export function repFeatures(metrics: RepMetrics | null, touched: number | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (metrics) {
    const put = (k: string, v: number, d = 3) => { if (Number.isFinite(v)) out[k] = Math.round(v * 10 ** d) / 10 ** d; };
    put("rom", metrics.rom); put("hold_ms", metrics.holdMs, 0); put("duration_ms", metrics.durationMs, 0);
    put("peak_speed", metrics.peakSpeed); put("ldlj", metrics.ldlj); put("tremor", metrics.tremor, 4);
  }
  if (touched) out.touched_finger = touched;
  return out;
}
