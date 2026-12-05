/**
 * Per-repetition movement metrics from the calibrated progress signal (0 = rest, 1 = target) sampled over one
 * repetition. Words for the patient, numbers for the therapist.
 *
 * - rom: highest progress reached (1.0 = the calibrated target)
 * - holdMs: time spent at or above the target threshold
 * - durationMs, peakSpeed (progress per second)
 * - ldlj: log dimensionless jerk (Balasubramanian 2015 / Hogan & Sternad 2009); higher (less negative) = smoother.
 *   Computed on the smoothed signal; a short-window measure, so it is compared within a person over time.
 * - tremor: RMS of the raw-minus-smoothed signal (high-frequency residual), in progress units. A practice indicator,
 *   not a clinical tremor measurement (webcam frame rates cap the band at ~7–15 Hz).
 */
import { nanMean } from "./num";

export interface Sample { t: number; raw: number; smooth: number; value?: number }
export interface RepMetrics {
  rom: number;
  holdMs: number;
  durationMs: number;
  peakSpeed: number;
  ldlj: number;
  tremor: number;
  /** Range of the underlying signal within the repetition, in its own unit (degrees for joint angles). */
  romRaw: number;
}

export function repMetrics(samples: readonly Sample[], targetThreshold: number): RepMetrics {
  const s = samples.filter((x) => Number.isFinite(x.smooth));
  if (s.length < 3) return { rom: NaN, holdMs: 0, durationMs: 0, peakSpeed: NaN, ldlj: NaN, tremor: NaN, romRaw: NaN };
  const t0 = s[0]!.t, t1 = s[s.length - 1]!.t;
  const durationMs = t1 - t0;
  let rom = -Infinity, holdMs = 0, peakSpeed = 0;
  const vel: { t: number; v: number }[] = [];
  for (let i = 0; i < s.length; i++) {
    rom = Math.max(rom, s[i]!.smooth);
    if (i > 0) {
      const dt = (s[i]!.t - s[i - 1]!.t) / 1000;
      if (dt > 0) {
        const v = (s[i]!.smooth - s[i - 1]!.smooth) / dt;
        vel.push({ t: (s[i]!.t + s[i - 1]!.t) / 2, v });
        peakSpeed = Math.max(peakSpeed, Math.abs(v));
        if (s[i]!.smooth >= targetThreshold && s[i - 1]!.smooth >= targetThreshold) holdMs += s[i]!.t - s[i - 1]!.t;
      }
    }
  }
  // LDLJ from velocity: -ln( (T^3 / v_peak^2) * ∫ (d²v/dt²)² dt )
  let ldlj = NaN;
  if (vel.length >= 3 && peakSpeed > 1e-6 && durationMs > 0) {
    let integral = 0;
    for (let i = 1; i < vel.length - 1; i++) {
      const dtA = (vel[i]!.t - vel[i - 1]!.t) / 1000, dtB = (vel[i + 1]!.t - vel[i]!.t) / 1000;
      if (dtA <= 0 || dtB <= 0) continue;
      const jerk = ((vel[i + 1]!.v - vel[i]!.v) / dtB - (vel[i]!.v - vel[i - 1]!.v) / dtA) / ((dtA + dtB) / 2);
      integral += jerk * jerk * ((dtA + dtB) / 2);
    }
    const T = durationMs / 1000;
    ldlj = integral > 0 ? -Math.log((T ** 3 / peakSpeed ** 2) * integral) : NaN;
  }
  const tremor = Math.sqrt(nanMean(samples.filter((x) => Number.isFinite(x.raw) && Number.isFinite(x.smooth))
    .map((x) => (x.raw - x.smooth) ** 2)));
  const vals = samples.map((x) => x.value).filter((v): v is number => v !== undefined && Number.isFinite(v));
  const romRaw = vals.length ? Math.max(...vals) - Math.min(...vals) : NaN;
  return { rom, holdMs, durationMs, peakSpeed, ldlj, tremor, romRaw };
}

/**
 * Plain-language bands for the patient view. Calibrated on synthetic signals: an ideal smooth out-and-back movement
 * gives LDLJ ≈ -6.6 at 15–30 fps and 1.5–4 s; stepwise or oscillating ones give -11 to -19 (test/hand.test.ts).
 */
export function smoothnessWord(ldlj: number): "smooth" | "ok" | "jerky" | null {
  if (!Number.isFinite(ldlj)) return null;
  return ldlj > -8 ? "smooth" : ldlj > -11 ? "ok" : "jerky";
}
export function tremorWord(tremor: number): "steady" | "some" | "shaky" | null {
  if (!Number.isFinite(tremor)) return null;
  return tremor < 0.03 ? "steady" : tremor < 0.08 ? "some" : "shaky";
}

/** Finger tapping: rate (taps/s) and regularity (coefficient of variation of inter-tap intervals; lower = steadier). */
export function tapRhythm(tapTimesMs: readonly number[]): { rate: number; cv: number } {
  if (tapTimesMs.length < 3) return { rate: NaN, cv: NaN };
  const iv = tapTimesMs.slice(1).map((t, i) => t - tapTimesMs[i]!);
  const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
  const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
  return { rate: 1000 / mean, cv: sd / mean };
}
