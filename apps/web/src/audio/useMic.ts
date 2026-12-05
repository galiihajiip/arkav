/**
 * Microphone stage: permission, live level meter, voice-activity detection (VAD) and recording.
 * VAD is energy-based with an adaptive noise floor and a hangover, enough to auto-stop a phrase recording; speech
 * scoring itself lives in the speech module (Block 11).
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type MicError = "denied" | "no_mic" | "busy" | "insecure" | "unsupported" | "unknown";
export type MicStatus = "idle" | "starting" | "ready" | "recording" | "error";

export function mapMicError(e: unknown): MicError {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no_mic";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  if (name === "NotSupportedError" || name === "TypeError") return "unsupported";
  return "unknown";
}

export interface VadOptions { startDb?: number; hangoverMs?: number }

export function useMic() {
  const [status, setStatus] = useState<MicStatus>("idle");
  const [error, setError] = useState<MicError | null>(null);
  const [level, setLevel] = useState(0); // 0..1 (RMS mapped from -60..0 dBFS)
  const [speaking, setSpeaking] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const floorDb = useRef(-55);
  const lastVoice = useRef(0);
  const vadOpts = useRef<Required<VadOptions>>({ startDb: 12, hangoverMs: 900 });

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => undefined);
    ctx.current = null;
    setLevel(0); setSpeaking(false); setStatus("idle");
  }, []);

  const start = useCallback(async (opts: VadOptions = {}) => {
    vadOpts.current = { startDb: opts.startDb ?? 12, hangoverMs: opts.hangoverMs ?? 900 };
    setError(null);
    if (!window.isSecureContext) { setError("insecure"); setStatus("error"); return false; }
    if (!navigator.mediaDevices?.getUserMedia) { setError("unsupported"); setStatus("error"); return false; }
    setStatus("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.current = s;
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ac = new AC();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 1024;
      ac.createMediaStreamSource(s).connect(an);
      const buf = new Float32Array(an.fftSize);
      const tick = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const x of buf) sum += x * x;
        const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9);
        setLevel(Math.max(0, Math.min(1, (db + 60) / 60)));
        const now = performance.now();
        const above = db > floorDb.current + vadOpts.current.startDb;
        if (above) lastVoice.current = now;
        else floorDb.current = 0.98 * floorDb.current + 0.02 * Math.max(-80, db); // adapt to room noise when quiet
        setSpeaking(now - lastVoice.current < vadOpts.current.hangoverMs);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
      s.getAudioTracks()[0]?.addEventListener("ended", () => { setError("no_mic"); setStatus("error"); });
      setStatus("ready");
      return true;
    } catch (e) {
      setError(mapMicError(e)); setStatus("error"); return false;
    }
  }, []);

  /** Record until `stopRecording()` or, with autoStop, until the speaker has been silent for the hangover. */
  const record = useCallback((maxMs = 10_000): Promise<Blob | null> => new Promise((resolve) => {
    if (!stream.current || typeof MediaRecorder === "undefined") { resolve(null); return; }
    chunks.current = [];
    const r = new MediaRecorder(stream.current);
    recorder.current = r;
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = () => { setStatus(stream.current ? "ready" : "idle"); resolve(new Blob(chunks.current, { type: r.mimeType })); };
    r.start();
    setStatus("recording");
    const t0 = performance.now();
    let heard = false;
    const watch = () => {
      if (r.state !== "recording") return;
      const now = performance.now();
      if (now - lastVoice.current < 50) heard = true;
      const silentLong = heard && now - lastVoice.current > vadOpts.current.hangoverMs;
      if (silentLong || now - t0 > maxMs) r.stop();
      else setTimeout(watch, 100);
    };
    watch();
  }), []);

  const stopRecording = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); }, []);

  useEffect(() => stop, [stop]);
  return { status, error, level, speaking, start, stop, record, stopRecording };
}
