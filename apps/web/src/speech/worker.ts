/// <reference lib="webworker" />
// Speech analysis off the main thread: acoustic metrics (always available, no model) and on-device Whisper
// (loaded on first need from this site's own /models and /ort; nothing is sent anywhere).
import { pitch, syllableNuclei, voiceMetrics, type Lang } from "@regain/speech";
import { createAsr, type Asr } from "@regain/speech/asr";

export type ToSpeech =
  | { type: "init"; model: string }
  | { type: "analyse"; id: number; audio: Float32Array }
  | { type: "transcribe"; id: number; audio: Float32Array; lang: Lang }
  | { type: "score"; id: number; audio: Float32Array; lang: Lang; text: string }
  | { type: "scoreMany"; id: number; audio: Float32Array; lang: Lang; texts: string[] };

export type FromSpeech =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; loadMs: number; device: string }
  | { type: "init_error"; detail: string }
  | { type: "result"; id: number; value: unknown }
  | { type: "error"; id: number; detail: string };

const post = (m: FromSpeech) => (self as DedicatedWorkerGlobalScope).postMessage(m);
let asr: Promise<Asr> | null = null;

self.onmessage = async (e: MessageEvent<ToSpeech>) => {
  const m = e.data;
  if (m.type === "init") {
    if (asr) return;
    const t0 = performance.now();
    const files = new Map<string, [number, number]>();
    asr = (async () => {
      const progress = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress" && p.file) {
          files.set(p.file, [p.loaded ?? 0, p.total ?? 0]);
          let l = 0, t = 0; for (const [a, b] of files.values()) { l += a; t += b; }
          post({ type: "progress", loaded: l, total: t });
        }
      };
      return createAsr({ model: m.model, localPath: "/models/", allowRemote: false, wasmPaths: "/ort/", device: "wasm", progress });
    })();
    try { await asr; post({ type: "ready", loadMs: performance.now() - t0, device: "wasm" }); }
    catch (err) { asr = null; post({ type: "init_error", detail: String(err) }); }
    return;
  }
  try {
    if (m.type === "analyse") {
      const v = voiceMetrics(m.audio, 16000);
      const p = pitch(m.audio, 16000);
      const nuclei = syllableNuclei(m.audio, 16000, p).times;
      post({ type: "result", id: m.id, value: { metrics: v, pitch: p.map((f) => ({ t: f.t, f0: f.f0, r: 0 })), nuclei } });
      return;
    }
    if (!asr) throw new Error("asr_not_loaded");
    const a = await asr;
    if (m.type === "transcribe") post({ type: "result", id: m.id, value: await a.transcribe(m.audio, m.lang) });
    else if (m.type === "score") post({ type: "result", id: m.id, value: await a.scoreText(m.audio, m.lang, m.text) });
    else post({ type: "result", id: m.id, value: await a.scoreMany(m.audio, m.lang, m.texts) });
  } catch (err) {
    post({ type: "error", id: m.id, detail: String(err) });
  }
};
