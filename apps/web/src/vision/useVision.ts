import type { Frame } from "@regain/vision";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Delegate, FromWorker, ModelKind, ToWorker } from "./protocol";

const SLOW_GPU_MS = 120;
const PROBE_WARMUP = 3; // first frames include shader compilation
const PROBE_N = 8;
/** Results after which the delegate choice is settled (a slow GPU is swapped for the CPU before this). Screens that
 * time a recording or a session start their clock after this many results, so the swap never falls inside it. */
export const SETTLED_RESULTS = PROBE_WARMUP + PROBE_N + 1;

export type VisionError = "model_load_failed";
export interface VisionStats { fps: number; inferMs: number; delegate: Delegate | null; loadMs: number }

/**
 * On-device landmark inference on a live <video> (the camera itself is managed by useCamera). Frames are sent to the worker one at a time (backpressure): if inference is
 * slower than the camera, frames are skipped instead of queued, so feedback latency stays bounded.
 */
export function useVision(videoRef: RefObject<HTMLVideoElement | null>, models: ModelKind[], onFrame: (f: Frame) => void) {
  const workerRef = useRef<Worker | null>(null);
  const busy = useRef(false);
  const sentAt = useRef(0);
  const running = useRef(false);
  const lastT = useRef(0);
  const counter = useRef({ n: 0, since: performance.now(), inferSum: 0 });
  const probe = useRef<{ delegate: Delegate | null; samples: number[]; opts: { poseVariant?: "lite" | "full"; delegate?: Delegate } }>({ delegate: null, samples: [], opts: {} });
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const [status, setStatus] = useState<"idle" | "starting" | "running" | "error">("idle");
  const [error, setError] = useState<VisionError | null>(null);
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
    setStatus("starting");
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
  }, [models, pump, videoRef]);

  const stop = useCallback(() => {
    running.current = false;
    workerRef.current?.terminate();
    workerRef.current = null;
    busy.current = false;
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);
  return { start, stop, status, error, stats };
}
