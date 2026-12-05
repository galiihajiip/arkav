/**
 * Device-side storage for hand data that later screens reuse: the healthy-hand reference (per healthy side) and the
 * last calibration per exercise and side (so a game can start without re-calibrating). The reference is also synced
 * to the profile as a `healthy_ref` calibration when the patient allowed cloud sync.
 */
import type { Calibration, Five, HandReference, Side } from "@regain/vision";

export interface StoredReference extends HandReference { side: Side; recordedAt: string }

const refKey = (healthySide: Side) => `regain.handRef.${healthySide}`;
const calKey = (exercise: string, side: Side) => `regain.cal.${exercise}.${side}`;

export function loadReference(healthySide: Side): StoredReference | null {
  try { return JSON.parse(localStorage.getItem(refKey(healthySide)) ?? "null") as StoredReference | null; } catch { return null; }
}
export function saveReference(r: StoredReference): void {
  try { localStorage.setItem(refKey(r.side), JSON.stringify(r)); } catch { /* storage full: keep in memory only */ }
}
export function loadCalibration(exercise: string, side: Side): Calibration | null {
  try { return JSON.parse(localStorage.getItem(calKey(exercise, side)) ?? "null") as Calibration | null; } catch { return null; }
}
export function saveCalibration(exercise: string, side: Side, c: Calibration): void {
  try { localStorage.setItem(calKey(exercise, side), JSON.stringify(c)); } catch { /* ignore */ }
}

export const otherSide = (s: Side): Side => (s === "left" ? "right" : "left");

/** Sync payload for the reference (`healthy_ref` calibration, values per finger). */
export function referenceCalibration(r: StoredReference, exercise = "open_hand") {
  const names = ["thumb", "index", "middle", "ring", "pinky"] as const;
  return {
    id: crypto.randomUUID(), exercise_slug: exercise, side: r.side, kind: "healthy_ref" as const, framing: "close_up" as const,
    values: Object.fromEntries(names.map((n, i) => [`ext_${n}`, Math.round(r.extension[i]! * 1000) / 1000])) as Record<string, number>,
    recorded_at: r.recordedAt,
  };
}

export const meanFive = (xs: Five[]): Five =>
  [0, 1, 2, 3, 4].map((i) => {
    const v = xs.map((x) => x[i]!).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  }) as Five;
