/**
 * Language-agnostic acoustic speech metrics, computed on the device from mono PCM (any sample rate; 16 kHz typical).
 * The algorithms follow Praat so the numbers can be checked against Praat/parselmouth
 * (test/fixtures/reference.json, made by ml/bench/export_speech_fixtures.py):
 * - intensity: Praat "To Intensity" (Kaiser-20 window 6.4 / min pitch, mean subtracted, dB re 2·10⁻⁵);
 * - pitch: Boersma (1993) autocorrelation with the window's autocorrelation divided out, Praat's candidate strengths
 *   (octave cost relative to the pitch ceiling) and Viterbi path (voicing 0.45, silence 0.03, octave 0.01, octave jump 0.35, voiced/unvoiced 0.14);
 * - HNR from the normalised autocorrelation peak, 10·log10(r / (1 − r));
 * - syllable nuclei: de Jong & Wempe (2009): intensity peaks ≥ 2 dB above the preceding dip, above the
 *   99th-percentile intensity − 25 dB, and voiced; pauses are sub-threshold stretches ≥ 0.3 s.
 * A phone microphone is not calibrated, so absolute dB only compare within one device; trends are what matter.
 */

export interface PitchFrame { t: number; f0: number; r: number }
export interface IntensityFrame { t: number; db: number }

const I0 = (x: number) => { let s = 1, term = 1; for (let k = 1; k < 50; k++) { term *= (x / (2 * k)) ** 2; s += term; if (term < 1e-12 * s) break; } return s; };

export function intensity(x: Float32Array, sr: number, minPitch = 75, step = 0.01): IntensityFrame[] {
  const winDur = 6.4 / minPitch; // Praat: physical Kaiser window 6.4 / min pitch (effective 3.2 / min pitch)
  const n = Math.round(winDur * sr) | 1;
  const half = (n - 1) / 2;
  const w = new Float64Array(n);
  const b = 20, ib = I0(b);
  for (let i = 0; i < n; i++) { const u = (i - half) / half; w[i] = I0(b * Math.sqrt(Math.max(0, 1 - u * u))) / ib; }
  let wsum = 0; for (let i = 0; i < n; i++) wsum += w[i]!;
  const out: IntensityFrame[] = [];
  const dur = x.length / sr;
  const count = Math.floor((dur - winDur) / step) + 1;
  const t1 = (dur - (count - 1) * step) / 2;
  for (let f = 0; f < count; f++) {
    const t = t1 + f * step;
    const s0 = Math.round(t * sr - half);
    let mean = 0; for (let i = 0; i < n; i++) mean += (x[s0 + i] ?? 0);
    mean /= n;
    let e = 0; for (let i = 0; i < n; i++) { const v = (x[s0 + i] ?? 0) - mean; e += w[i]! * v * v; }
    const p = e / wsum;
    out.push({ t, db: p <= 1e-20 ? -300 : 10 * Math.log10(p / 4e-10) });
  }
  return out;
}

interface Cand { f: number; s: number }

export interface PitchOptions { minPitch?: number; maxPitch?: number; step?: number; voicing?: number; silence?: number; octaveCost?: number; jumpCost?: number; vuvCost?: number; periods?: number }

export function pitch(x: Float32Array, sr: number, o: PitchOptions = {}): PitchFrame[] {
  const minP = o.minPitch ?? 75, maxP = o.maxPitch ?? 600, step = o.step ?? 0.01, periods = o.periods ?? 3;
  const vThr = o.voicing ?? 0.45, sThr = o.silence ?? 0.03, oc = o.octaveCost ?? 0.01;
  const jc = (o.jumpCost ?? 0.35) * 0.01 / step, vc = (o.vuvCost ?? 0.14) * 0.01 / step;
  const winDur = periods / minP;
  const n = Math.round(winDur * sr);
  const minLag = Math.max(2, Math.floor(sr / maxP)), maxLag = Math.min(n - 1, Math.ceil(sr / minP));
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n);
  const rw = new Float64Array(maxLag + 2);
  for (let k = 0; k <= maxLag + 1; k++) { let s = 0; for (let i = 0; i + k < n; i++) s += w[i]! * w[i + k]!; rw[k] = s; }
  for (let k = maxLag + 1; k >= 0; k--) rw[k] = rw[k]! / rw[0]!;
  let globalPeak = 0; for (let i = 0; i < x.length; i++) globalPeak = Math.max(globalPeak, Math.abs(x[i]!));
  let gmean = 0; for (let i = 0; i < x.length; i++) gmean += x[i]!; gmean /= Math.max(1, x.length);
  globalPeak = Math.max(1e-9, globalPeak - Math.abs(gmean));
  const dur = x.length / sr;
  const count = Math.max(0, Math.floor((dur - winDur) / step) + 1);
  const t1 = (dur - (count - 1) * step) / 2;
  const frames: { t: number; c: Cand[] }[] = [];
  const buf = new Float64Array(n);
  const r = new Float64Array(maxLag + 2);
  for (let f = 0; f < count; f++) {
    const t = t1 + f * step;
    const s0 = Math.round(t * sr - n / 2);
    let mean = 0; for (let i = 0; i < n; i++) mean += x[s0 + i] ?? 0;
    mean /= n;
    let localPeak = 0;
    for (let i = 0; i < n; i++) { const v = (x[s0 + i] ?? 0) - mean; buf[i] = v * w[i]!; localPeak = Math.max(localPeak, Math.abs(buf[i]!)); }
    const cands: Cand[] = [];
    // Unvoiced candidate (Praat): stronger when the frame is quiet relative to the loudest part.
    const unv = vThr + Math.max(0, 2 - (localPeak / globalPeak) / (sThr / (1 + vThr)));
    cands.push({ f: 0, s: unv });
    if (localPeak > 0) {
      let r0 = 0; for (let i = 0; i < n; i++) r0 += buf[i]! * buf[i]!;
      for (let k = minLag - 1; k <= maxLag + 1; k++) {
        let s = 0; for (let i = 0; i + k < n; i++) s += buf[i]! * buf[i + k]!;
        r[k] = s / r0 / rw[k]!;
      }
      for (let k = minLag; k <= maxLag; k++) {
        const a = r[k - 1]!, b = r[k]!, c = r[k + 1]!;
        if (b > a && b >= c && b > 0.5 * vThr) {
          const d = a - 2 * b + c;
          const dk = d < 0 ? (0.5 * (a - c)) / d : 0;
          const lag = k + dk;
          const peak = Math.min(1, b - 0.25 * (a - c) * dk);
          const f0 = sr / lag;
          if (f0 < minP || f0 > maxP) continue;
          cands.push({ f: f0, s: peak - oc * Math.log2(maxP / f0) });
        }
      }
    }
    cands.sort((p, q) => (q.f ? q.s : -1) - (p.f ? p.s : -1));
    const voiced = cands.filter((c) => c.f > 0).slice(0, 14);
    frames.push({ t, c: [cands.find((c) => c.f === 0)!, ...voiced] });
  }
  // Viterbi (Praat "Pitch: path finder"): maximise strengths minus transition costs.
  if (!frames.length) return [];
  const delta: number[][] = [frames[0]!.c.map((c) => c.s)];
  const psi: number[][] = [frames[0]!.c.map(() => 0)];
  for (let f = 1; f < frames.length; f++) {
    const prev = frames[f - 1]!.c, cur = frames[f]!.c, dPrev = delta[f - 1]!;
    const d: number[] = [], p: number[] = [];
    for (let j = 0; j < cur.length; j++) {
      let best = -Infinity, arg = 0;
      for (let i = 0; i < prev.length; i++) {
        const a = prev[i]!.f, b = cur[j]!.f;
        const cost = a === 0 && b === 0 ? 0 : a === 0 || b === 0 ? vc : jc * Math.abs(Math.log2(a / b));
        const v = dPrev[i]! - cost;
        if (v > best) { best = v; arg = i; }
      }
      d.push(best + cur[j]!.s); p.push(arg);
    }
    delta.push(d); psi.push(p);
  }
  const last = delta[delta.length - 1]!;
  let j = last.indexOf(Math.max(...last));
  const out: PitchFrame[] = new Array(frames.length);
  for (let f = frames.length - 1; f >= 0; f--) {
    const c = frames[f]!.c[j]!;
    out[f] = { t: frames[f]!.t, f0: c.f, r: c.f ? Math.min(0.99999, c.s + oc * Math.log2(maxP / c.f)) : 0 };
    j = psi[f]![j]!;
  }
  return out;
}

const pct = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * p / 100; const lo = Math.floor(i), hi = Math.ceil(i); return s[lo]! + (s[hi]! - s[lo]!) * (i - lo); };
const median = (v: number[]) => pct(v, 50);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]) => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
const f0At = (p: PitchFrame[], t: number) => { if (!p.length) return 0; const step = p.length > 1 ? p[1]!.t - p[0]!.t : 0.01; const i = Math.round((t - p[0]!.t) / step); return p[Math.max(0, Math.min(p.length - 1, i))]!.f0; };

export interface Nuclei { times: number[]; pauses: number[]; speakingS: number; start: number; end: number }

/** de Jong & Wempe syllable nuclei + silent pauses (thresholds as in their published Praat script). */
export function syllableNuclei(x: Float32Array, sr: number, p: PitchFrame[] = pitch(x, sr), o = { silenceDb: -25, minDip: 2, minPause: 0.3 }): Nuclei {
  const step = 0.016;
  const inten = intensity(x, sr, 50, step);
  const v = inten.map((f) => f.db);
  // Relative threshold as in de Jong & Wempe, plus an absolute floor (≈ −64 dBFS) so digital silence is not "speech".
  const thr = Math.max(pct(v, 99) + o.silenceDb, 30);
  const kept: number[] = [];
  for (let i = 1; i < v.length - 1; i++) {
    if (!(v[i]! > v[i - 1]! && v[i]! >= v[i + 1]! && v[i]! > thr)) continue;
    const prev = kept.length ? kept[kept.length - 1]! : 0;
    let dip = v[i]!; for (let k = prev; k <= i; k++) dip = Math.min(dip, v[k]!);
    if (v[i]! - dip >= o.minDip || !kept.length) {
      if (f0At(p, inten[i]!.t) > 0) kept.push(i);
    } else if (v[i]! > v[kept[kept.length - 1]!]!) kept[kept.length - 1] = i;
  }
  const sounding = v.map((d) => d > thr);
  const first = sounding.indexOf(true), last = sounding.lastIndexOf(true);
  const pauses: number[] = [];
  if (first >= 0) {
    let run = 0;
    for (let i = first; i <= last; i++) {
      if (!sounding[i]) run++;
      else { if (run * step >= o.minPause) pauses.push(run * step); run = 0; }
    }
  }
  return {
    times: kept.map((i) => inten[i]!.t), pauses,
    speakingS: first >= 0 ? (last - first + 1) * step : 0,
    start: first >= 0 ? inten[first]!.t : 0, end: first >= 0 ? inten[last]!.t : 0,
  };
}

/** Longest voiced stretch (s), bridging unvoiced gaps shorter than `bridge` (a breath catch, a crackle). */
export function longestVoiced(p: PitchFrame[], bridge = 0.25): number {
  if (p.length < 2) return 0;
  const dt = p[1]!.t - p[0]!.t;
  let best = 0, cur = 0, gap = 0;
  for (const f of p) {
    if (f.f0 > 0) { cur += dt + gap; gap = 0; best = Math.max(best, cur); }
    else if (cur > 0) { gap += dt; if (gap > bridge) { cur = 0; gap = 0; } }
  }
  return best;
}

/**
 * Harmonics-to-noise ratio per voiced frame (dB), like Praat "To Harmonicity (cc)": forward cross-correlation over
 * one period of the pitch floor (rectangular window) at the best lag near the frame's period: HNR = 10·log10(r/(1−r)).
 */
export function harmonicity(x: Float32Array, sr: number, p: PitchFrame[], minPitch = 75): number[] {
  const W = Math.round(sr / minPitch);
  const out: number[] = [];
  for (const f of p) {
    if (!(f.f0 > 0)) continue;
    const T = sr / f.f0;
    const lo = Math.max(2, Math.floor(T * 0.9)), hi = Math.ceil(T * 1.1);
    const s0 = Math.round(f.t * sr - (W + T) / 2);
    if (s0 < 0 || s0 + W + hi + 1 >= x.length) continue;
    const r = new Float64Array(hi + 2);
    for (let k = lo - 1; k <= hi + 1; k++) {
      let xy = 0, xx = 0, yy = 0;
      for (let i = 0; i < W; i++) { const a = x[s0 + i]!, b = x[s0 + i + k]!; xy += a * b; xx += a * a; yy += b * b; }
      r[k] = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
    }
    let best = 0;
    for (let k = lo; k <= hi; k++) {
      const a = r[k - 1]!, b = r[k]!, c = r[k + 1]!;
      if (b >= a && b >= c) { const d = a - 2 * b + c; const dk = d < 0 ? (0.5 * (a - c)) / d : 0; best = Math.max(best, b - 0.25 * (a - c) * dk); }
    }
    if (best > 0) { const rr = Math.min(best, 0.999999); out.push(10 * Math.log10(rr / (1 - rr))); }
  }
  return out;
}

export interface VoiceMetrics {
  durationS: number;
  f0Median: number | null;
  /** F0 variability in semitones (monotone speech is low). */
  f0SdSt: number | null;
  voicedFraction: number;
  intensityMean: number;
  /** Loudness variability (dB) over sounding frames. */
  intensitySd: number;
  hnrMean: number | null;
  /** Maximum phonation time: longest voiced stretch (s). */
  mpt: number;
  syllables: number;
  syllableTimes: number[];
  pauses: number;
  pauseS: number;
  speakingS: number;
  /** Syllables per second from the first to the last sound. */
  speechRate: number | null;
  /** Syllables per second excluding pauses. */
  articulationRate: number | null;
  pauseRatio: number | null;
}

export function voiceMetrics(x: Float32Array, sr: number): VoiceMetrics {
  const p = pitch(x, sr);
  const voiced = p.filter((f) => f.f0 > 0);
  const st = voiced.map((f) => 12 * Math.log2(f.f0 / 100));
  const inten = intensity(x, sr).map((f) => f.db);
  const floor = pct(inten, 99) - 25;
  const loud = inten.filter((d) => d > floor);
  const h = harmonicity(x, sr, p);
  const nu = syllableNuclei(x, sr, p);
  const pauseS = nu.pauses.reduce((a, b) => a + b, 0);
  const n = nu.times.length;
  return {
    durationS: x.length / sr,
    f0Median: voiced.length ? median(voiced.map((f) => f.f0)) : null,
    f0SdSt: st.length ? sd(st) : null,
    voicedFraction: p.length ? voiced.length / p.length : 0,
    intensityMean: loud.length ? mean(loud) : NaN,
    intensitySd: loud.length ? sd(loud) : NaN,
    hnrMean: h.length ? mean(h) : null,
    mpt: longestVoiced(p),
    syllables: n, syllableTimes: nu.times,
    pauses: nu.pauses.length, pauseS, speakingS: nu.speakingS,
    speechRate: nu.speakingS > 0.3 ? n / nu.speakingS : null,
    articulationRate: nu.speakingS - pauseS > 0.3 ? n / (nu.speakingS - pauseS) : null,
    pauseRatio: nu.speakingS > 0.3 ? pauseS / nu.speakingS : null,
  };
}

export interface DdkMetrics { syllables: number; rate: number | null; regularityCv: number | null; durationS: number }

/** Diadochokinesis ("pa-ta-ka"): syllables per second between the first and last syllable, and the coefficient of
 * variation of the intervals (lower = steadier rhythm). */
export function ddkMetrics(times: number[]): DdkMetrics {
  const n = times.length;
  if (n < 3) return { syllables: n, rate: null, regularityCv: null, durationS: n ? times[n - 1]! - times[0]! : 0 };
  const iv = times.slice(1).map((t, i) => t - times[i]!);
  const m = mean(iv);
  return { syllables: n, rate: (n - 1) / (times[n - 1]! - times[0]!), regularityCv: sd(iv) / m, durationS: times[n - 1]! - times[0]! };
}
