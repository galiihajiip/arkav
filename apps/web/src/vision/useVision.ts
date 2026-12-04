import type { Frame } from "@regain/vision";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Delegate, FromWorker, ModelKind, ToWorker } from "./protocol";

const SLOW_GPU_MS = 120;
const PROBE_WARMUP = 3; // first frames include shader compilation
const PROBE_N = 8;

export type CameraError = "denied" | "no_camera" | "busy" | "insecure" | "unsupported" | "model_load_failed" | "unknown";
export interface VisionStats { fps: number; inferMs: number; delegate: Delegate | null; loadMs: number }

function mapError(e: unknown): CameraError {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no_camera";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unknown";
}

/**
 * Camera + on-device landmark inference. Frames are sent to the worker one at a time (backpressure): if inference is
 * slower than the camera, frames are skipped instead of queued, so feedback latency stays bounded.
 */
export function useVision(models: ModelKind[], onFrame: (f: Frame) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const sentAt = useRef(0);
  const running = useRef(false);
  const lastT = useRef(0);
  const counter = useRef({ n: 0, since: performance.now(), inferSum: 0 });
  const probe = useRef<{ delegate: Delegate | null; samples: number[]; opts: { poseVariant?: "lite" | "full"; delegate?: Delegate } }>({ delegate: null, samples: [], opts: {} });
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const [status, setStatus] = useState<"idle" | "starting" | "running" | "error">("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [stats, setStats] = useState<VisionStats>({ fps: 0, inferMs: 0, delegate: null, loadMs: 0 });

  const pump = useCallback(async () => {
    const v = videoRef.current;
    if (!running.current || !v || !workerRef.current) return;
    if (!busy.current && v.readyState >= 2 && !document.hidden) {
      busy.current = true;
      try {
        const bitmap = await createImageBitmap(v);
        const t = Math.max(Math.round(performance.now()), lastT.current + 1); // MediaPipe needs increasing timestamps
        lastT.current = t;
        sentAt.current = performance.now();
        workerRef.current.postMessage({ type: "frame", bitmap, tMs: t } satisfies ToWorker, [bitmap]);
      } catch {
        busy.current = false;
      }
    }
    if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) v.requestVideoFrameCallback(() => void pump());
    else requestAnimationFrame(() => void pump());
  }, []);

  const start = useCallback(async (opts: { poseVariant?: "lite" | "full"; delegate?: Delegate } = {}) => {
    setError(null);
    probe.current.opts = opts;
    if (!window.isSecureContext) { setError("insecure"); setStatus("error"); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setError("unsupported"); setStatus("error"); return; }
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      v.muted = true;
      v.playsInline = true;
      await v.play();
    } catch (e) {
      setError(mapError(e)); setStatus("error"); return;
    }
    const spawn = (delegate: Delegate) => {
      workerRef.current?.terminate(); // a fresh worker gives a clean WASM/GL state (re-init in place was unreliable)
      running.current = false;
      busy.current = false;
      probe.current = { delegate: null, samples: [], opts };
      const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      workerRef.current = w;
      w.onmessage = (e: MessageEvent<FromWorker>) => handle(e.data);
      w.postMessage({ type: "init", models, poseVariant: opts.poseVariant ?? "full", delegate } satisfies ToWorker);
    };
    const handle = (m: FromWorker) => {
      if (m.type === "ready") {
        probe.current.delegate = m.delegate;
        probe.current.samples = [];
        setStats((s) => ({ ...s, delegate: m.delegate, loadMs: Math.round(m.loadMs) }));
        setStatus("running");
        running.current = true;
        void pump();
      } else if (m.type === "result") {
        busy.current = false;
        const c = counter.current;
        c.n++; c.inferSum += m.inferMs;
        // Adaptive delegate: a "GPU" backed by software rendering can be 10x slower than WASM CPU (measured ~480 ms vs
        // ~60 ms per frame round trip). After warm-up, if GPU is slow, restart on CPU automatically.
        const pr = probe.current;
        if (pr.delegate === "GPU" && pr.samples.length < PROBE_WARMUP + PROBE_N) {
          pr.samples.push(performance.now() - sentAt.current); // round trip: what the user actually feels
          if (pr.samples.length === PROBE_WARMUP + PROBE_N) {
            const med = pr.samples.slice(PROBE_WARMUP).sort((a, b) => a - b)[Math.floor(PROBE_N / 2)]!;
            console.info(`vision: GPU median round trip ${Math.round(med)} ms/frame`);
            if (med > SLOW_GPU_MS) {
              console.info("vision: switching to CPU");
              spawn("CPU");
              return;
            }
          }
        }
        const now = performance.now();
        if (now - c.since >= 1000) {
          setStats((s) => ({ ...s, fps: Math.round((c.n * 1000) / (now - c.since)), inferMs: Math.round(c.inferSum / c.n) }));
          counter.current = { n: 0, since: now, inferSum: 0 };
        }
        onFrameRef.current(m.frame);
      } else if (m.type === "error") {
        busy.current = false;
        if (m.code === "model_load_failed") { setError("model_load_failed"); setStatus("error"); }
        console.warn("vision worker:", m.code, m.detail);
      }
    };
    spawn(opts.delegate ?? "GPU");
  }, [models, pump]);

  const stop = useCallback(() => {
    running.current = false;
    workerRef.current?.terminate();
    workerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    busy.current = false;
    setStatus("idle");
  }, []);

  // Keep the screen awake while exercising; re-acquire after the tab becomes visible again.
  useEffect(() => {
    if (status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => { try { lock = await navigator.wakeLock.request("screen"); } catch { /* not allowed */ } };
    const onVis = () => { if (!document.hidden) void acquire(); };
    void acquire();
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); void lock?.release(); };
  }, [status]);

  useEffect(() => stop, [stop]);
  return { videoRef, start, stop, status, error, stats };
}
