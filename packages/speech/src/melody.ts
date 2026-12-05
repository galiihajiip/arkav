/**
 * Melodic/rhythmic practice scoring. Pitch is judged relative to the person's own middle pitch (so any voice works),
 * and timing relative to the beat, starting from their first syllable (so a late start is not an error).
 */
import type { PitchFrame } from "./acoustics";

export interface MelodyResult {
  /** Per syllable: sung high/low (null = not voiced there), whether it matched, timing error in ms. */
  syllables: { expected: "H" | "L"; sung: "H" | "L" | null; match: boolean; timingMs: number | null }[];
  pitchMatch: number;
  /** Share of syllables within 250 ms of their beat. */
  onBeat: number;
  /** Semitone contour for drawing: t (s from the first beat), st relative to the person's middle pitch. */
  contour: { t: number; st: number }[];
}

export function scoreMelody(p: PitchFrame[], nuclei: number[], pattern: ("H" | "L")[], beatMs: number): MelodyResult {
  const beat = beatMs / 1000;
  const voiced = p.filter((f) => f.f0 > 0);
  const t0 = nuclei.length ? nuclei[0]! : voiced.length ? voiced[0]!.t : 0;
  const st = (f: number) => 12 * Math.log2(f / 100);
  const per = pattern.map((_, i) => {
    const c = t0 + i * beat;
    const v = voiced.filter((f) => f.t >= c - beat * 0.35 && f.t <= c + beat * 0.65).map((f) => st(f.f0)).sort((a, b) => a - b);
    return v.length >= 3 ? v[Math.floor(v.length / 2)]! : null;
  });
  const have = per.filter((v): v is number => v !== null);
  const mid = have.length ? (Math.max(...have) + Math.min(...have)) / 2 : 0;
  const syllables = pattern.map((exp, i) => {
    const v = per[i] ?? null;
    const sung: "H" | "L" | null = v === null ? null : v >= mid ? "H" : "L";
    const c = t0 + i * beat;
    const near = nuclei.filter((t) => Math.abs(t - c) < beat / 2).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0];
    return { expected: exp, sung, match: sung === exp, timingMs: near === undefined ? null : Math.round((near - c) * 1000) };
  });
  // A flat voice (range < 1 semitone) has no high/low: nothing matches.
  const flat = have.length < 2 || Math.max(...have) - Math.min(...have) < 1;
  if (flat) for (const s of syllables) s.match = false;
  const n = pattern.length;
  return {
    syllables,
    pitchMatch: syllables.filter((s) => s.match).length / n,
    onBeat: syllables.filter((s) => s.timingMs !== null && Math.abs(s.timingMs) <= 250).length / n,
    contour: voiced.map((f) => ({ t: f.t - t0, st: st(f.f0) - (have.length ? mid : 0) })),
  };
}
