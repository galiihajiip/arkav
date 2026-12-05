/**
 * Microphone recording for speech practice: countdown (measures room noise), live level, automatic stop after the
 * person finishes, manual stop, and plain error codes. Raw processing is off (no echo cancellation, noise
 * suppression or automatic gain), because those change loudness and pitch measures. Audio stays in memory on the
 * device; only numbers are synced (with consent).
 *
 * Test hook: `window.__REGAIN_AUDIO_REPLAY__` (URL of a WAV) replaces the microphone with that file, played through
 * the same audio graph (worklet, level meter, end-pointing), so E2E can drive the whole flow with known speech.
 */
import { dbfs, Endpointer, resampleTo16k } from "@regain/speech";
import { useCallback, useEffect, useRef, useState } from "react";

export type MicError = "denied" | "no_mic" | "busy" | "insecure" | "unsupported" | "unknown";
export type RecStatus = "idle" | "countdown" | "recording" | "error";

export interface Recording { audio: Float32Array; sr: 16000; durationS: number; noiseDb: number; peakDb: number; noSpeech: boolean; clipped: boolean; blobUrl: string }

export function mapMicError(e: unknown): MicError {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no_mic";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unknown";
}

const replayUrl = () => (window as unknown as { __REGAIN_AUDIO_REPLAY__?: string | null }).__REGAIN_AUDIO_REPLAY__ ?? null;

/** 16-bit WAV for local replay ("listen to my attempt"). */
function wavBlob(x: Float32Array, sr: number): Blob {
  const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i]!)) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}

export function useRecorder() {
  const [status, setStatus] = useState<RecStatus>("idle");
  const [error, setError] = useState<MicError | null>(null);
  const [level, setLevel] = useState(0);
  const [count, setCount] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const urls = useRef<string[]>([]);

  const release = useCallback(() => {
    stopRef.current?.();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
  }, []);
  useEffect(() => () => { release(); urls.current.forEach((u) => URL.revokeObjectURL(u)); }, [release]);

  /** Must be called from a tap (browsers only start audio after a user gesture). */
  const record = useCallback(async (o: { maxSec: number; stopSilenceSec: number; countdown?: number }): Promise<Recording | null> => {
    setError(null);
    if (!window.isSecureContext) { setError("insecure"); setStatus("error"); return null; }
    const replay = replayUrl();
    if (!replay && !navigator.mediaDevices?.getUserMedia) { setError("unsupported"); setStatus("error"); return null; }
    if (typeof AudioWorkletNode === "undefined") { setError("unsupported"); setStatus("error"); return null; }
    try {
      const ctx = ctxRef.current ?? new AudioContext();
      ctxRef.current = ctx;
      await ctx.resume();
      await ctx.audioWorklet.addModule("/audio/recorder-worklet.js");
      let source: AudioNode;
      let file: AudioBufferSourceNode | null = null;
      if (replay) {
        const buf = await ctx.decodeAudioData(await (await fetch(replay)).arrayBuffer());
        file = ctx.createBufferSource();
        file.buffer = buf;
        source = file;
      } else {
        streamRef.current ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
        source = ctx.createMediaStreamSource(streamRef.current);
      }
      const node = new AudioWorkletNode(ctx, "regain-recorder");
      const mute = ctx.createGain(); mute.gain.value = 0;
      source.connect(node); node.connect(mute); mute.connect(ctx.destination);
      const sr = ctx.sampleRate;
      const chunks: Float32Array[] = [];
      const noise: number[] = [];
      let phase: "countdown" | "rec" = "countdown", recSamples = 0, peak = -100, clipped = false;
      const countdown = o.countdown ?? 3;
      const done = new Promise<boolean>((resolve) => {
        let ep: Endpointer | null = null;
        const start = performance.now();
        setStatus("countdown"); setCount(countdown);
        const tick = window.setInterval(() => {
          const left = countdown - Math.floor((performance.now() - start) / 1000);
          if (phase === "countdown") {
            if (left > 0) setCount(left);
            else {
              phase = "rec"; setStatus("recording"); setCount(0);
              const sorted = [...noise].sort((a, b) => a - b);
              ep = new Endpointer(sorted.length ? sorted[Math.floor(sorted.length * 0.2)]! : -70, o.stopSilenceSec);
              file?.start();
            }
          }
        }, 100);
        const finish = (ok: boolean) => { window.clearInterval(tick); node.port.onmessage = null; try { file?.stop(); } catch { /* not started */ } source.disconnect(); node.disconnect(); resolve(ok); };
        stopRef.current = () => finish(true);
        node.port.onmessage = (e: MessageEvent<Float32Array>) => {
          const block = e.data;
          const db = dbfs(block);
          setLevel(Math.max(0, Math.min(1, (db + 60) / 60)));
          if (phase === "countdown") { noise.push(db); return; }
          chunks.push(block); recSamples += block.length;
          peak = Math.max(peak, db);
          for (let i = 0; i < block.length; i++) if (Math.abs(block[i]!) > 0.99) { clipped = true; break; }
          const t = recSamples / sr;
          setElapsed(t);
          const s = ep!.push(db, t);
          if (s === "stop" || t >= o.maxSec || (!ep!.started && t >= Math.min(8, o.maxSec))) finish(true);
        };
      });
      const ok = await done;
      stopRef.current = null;
      setStatus("idle"); setLevel(0);
      if (!ok) return null;
      const all = new Float32Array(recSamples);
      let off = 0; for (const c of chunks) { all.set(c, off); off += c.length; }
      const audio = resampleTo16k(all, sr);
      const sorted = [...noise].sort((a, b) => a - b);
      const url = URL.createObjectURL(wavBlob(audio, 16000));
      urls.current.push(url);
      return { audio, sr: 16000, durationS: audio.length / 16000, noiseDb: sorted.length ? sorted[Math.floor(sorted.length * 0.2)]! : -100, peakDb: peak,
        noSpeech: peak < -45, clipped, blobUrl: url };
    } catch (e) {
      setError(mapMicError(e)); setStatus("error");
      return null;
    }
  }, []);

  const stop = useCallback(() => stopRef.current?.(), []);
  return { status, error, level, count, elapsed, record, stop, release };
}
