export type P2 = readonly [number, number];
export const NAN2: P2 = [NaN, NaN];

export const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
export const norm = (a: P2): number => Math.hypot(a[0], a[1]);
export const dist = (a: P2, b: P2): number => norm(sub(a, b));
export const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Angle at b in degrees, NaN-propagating, identical to the benchmark's `ang` (1e-9 guard, clipped arccos). */
export function angleAt(a: P2, b: P2, c: P2): number {
  const v1 = sub(a, b);
  const v2 = sub(c, b);
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (norm(v1) * norm(v2) + 1e-9);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}
