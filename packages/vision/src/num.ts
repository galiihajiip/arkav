/** Numeric helpers that reproduce NumPy's NaN semantics exactly (needed for Python ↔ TS parity tests). */

export const isFiniteNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export function finite(xs: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < xs.length; i++) if (isFiniteNum(xs[i])) out.push(xs[i] as number);
  return out;
}

/** numpy.percentile with the default "linear" method, on finite values only (nanpercentile). NaN if none. */
export function nanPercentile(xs: ArrayLike<number>, q: number): number {
  const a = finite(xs).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const pos = (q / 100) * (a.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo]! + (a[hi]! - a[lo]!) * (pos - lo);
}

export const nanMedian = (xs: ArrayLike<number>): number => nanPercentile(xs, 50);

export function nanMean(xs: ArrayLike<number>): number {
  const a = finite(xs);
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
}

/** Population standard deviation (ddof=0) of finite values, as numpy.nanstd. */
export function nanStd(xs: ArrayLike<number>): number {
  const a = finite(xs);
  if (!a.length) return NaN;
  const m = a.reduce((s, v) => s + v, 0) / a.length;
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
}

export function nanMax(xs: ArrayLike<number>): number {
  const a = finite(xs);
  return a.length ? Math.max(...a) : NaN;
}

/** numpy.argmax semantics for a short list: the first NaN wins, otherwise the first maximum. */
export function argmaxNumpy(xs: readonly number[]): number {
  const nan = xs.findIndex((v) => Number.isNaN(v));
  if (nan >= 0) return nan;
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > xs[best]!) best = i;
  return best;
}

/** p95 − p5 of finite values; NaN when 5 or fewer finite values (matches the benchmark's `rng`). */
export function robustRange(xs: ArrayLike<number>): number {
  return finite(xs).length > 5 ? nanPercentile(xs, 95) - nanPercentile(xs, 5) : NaN;
}

/** pandas Series.interpolate(limit_direction="both"): linear between known points, edges filled with nearest. */
export function interpolateBoth(xs: ArrayLike<number>): number[] {
  const out = Array.from(xs, (v) => (isFiniteNum(v) ? v : NaN));
  const known: number[] = [];
  out.forEach((v, i) => Number.isFinite(v) && known.push(i));
  if (!known.length) return out;
  for (let i = 0; i < out.length; i++) {
    if (Number.isFinite(out[i])) continue;
    let j = 0;
    while (j < known.length && known[j]! < i) j++;
    const right = known[j];
    const left = known[j - 1];
    if (left === undefined) out[i] = out[right!]!;
    else if (right === undefined) out[i] = out[left]!;
    else out[i] = out[left]! + ((out[right]! - out[left]!) * (i - left)) / (right - left);
  }
  return out;
}

/** numpy.convolve(x, ones(k)/k, mode="same") with zero padding (centred moving average). */
export function movingAverageSame(xs: readonly number[], k = 5): number[] {
  const n = xs.length;
  const half = Math.floor((k - 1) / 2);
  const w = 1 / k; // numpy multiplies by the kernel weights (ones(k)/k) rather than dividing the sum
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i - half; j <= i - half + k - 1; j++) if (j >= 0 && j < n) s += xs[j]! * w;
    out[i] = s;
  }
  return out;
}

/** interpolate, then moving average if everything became finite (the benchmark's `smooth`). */
export function smoothSeries(xs: ArrayLike<number>, k = 5): number[] {
  const x = interpolateBoth(xs);
  return x.every(Number.isFinite) ? movingAverageSame(x, k) : x;
}
