/** Audio helpers shared by the recorder (main thread) and tests. */

/** Resample to 16 kHz (Whisper's rate) with a windowed-sinc low-pass (Blackman, cutoff 7.6 kHz) and linear phase. */
export function resampleTo16k(x: Float32Array, sr: number): Float32Array {
  if (sr === 16000) return x;
  const ratio = sr / 16000;
  const cutoff = 0.95 * Math.min(1, 1 / ratio); // relative to the input Nyquist
  const half = Math.ceil(16 * Math.max(1, ratio));
  const n = Math.floor(x.length / ratio);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = i * ratio;
    const k0 = Math.floor(c);
    let s = 0, ws = 0;
    for (let k = k0 - half + 1; k <= k0 + half; k++) {
      if (k < 0 || k >= x.length) continue;
      const d = k - c;
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * cutoff * d) / (Math.PI * cutoff * d);
      const u = (d + half) / (2 * half);
      const win = 0.42 - 0.5 * Math.cos(2 * Math.PI * u) + 0.08 * Math.cos(4 * Math.PI * u);
      const w = sinc * win;
      s += x[k]! * w; ws += w;
    }
    y[i] = ws ? s / ws : 0;
  }
  return y;
}

/** RMS level in dBFS (−100 for silence). */
export function dbfs(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!;
  const rms = Math.sqrt(s / Math.max(1, x.length));
  return rms > 1e-5 ? 20 * Math.log10(rms) : -100;
}

/**
 * Voice-activity end-pointing for auto-stop: speech starts when a block is 12 dB above the noise floor (and above
 * −55 dBFS); the recording ends after `stopSilenceSec` below floor + 6 dB once speech has started.
 */
export class Endpointer {
  started = false;
  private quietSince: number | null = null;
  constructor(private noiseDb: number, private stopSilenceSec: number) {}
  push(levelDb: number, tSec: number): "wait" | "speech" | "stop" {
    const loud = levelDb > Math.max(this.noiseDb + 12, -55);
    const quiet = levelDb < Math.max(this.noiseDb + 6, -60);
    if (loud) { this.started = true; this.quietSince = null; return "speech"; }
    if (!this.started) return "wait";
    if (quiet) { this.quietSince ??= tSec; if (tSec - this.quietSince >= this.stopSilenceSec) return "stop"; }
    else this.quietSince = null;
    return "speech";
  }
}
