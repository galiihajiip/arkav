/** Speech worker client: acoustic analysis (always) and on-device recognition (loaded on first need). */
import type { Lang, PitchFrame, VoiceMetrics, WordScore } from "@regain/speech";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FromSpeech, ToSpeech } from "./worker";

/** Whisper model served from /models (chosen in Block 11 by BM-ASR-1; see ADR-0014). */
export const ASR_MODEL = "whisper-base";

type DistOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
type Job = DistOmit<Extract<ToSpeech, { id: number }>, "id">;

export type AsrStatus = "off" | "loading" | "ready" | "error";
export interface Analysis { metrics: VoiceMetrics; pitch: PitchFrame[]; nuclei: number[] }

export function useSpeech() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, [(v: unknown) => void, (e: Error) => void]>());
  const nextId = useRef(1);
  const [asr, setAsr] = useState<AsrStatus>("off");
  const [progress, setProgress] = useState(0);

  const get = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<FromSpeech>) => {
      const m = e.data;
      if (m.type === "progress") setProgress(m.total ? m.loaded / m.total : 0);
      else if (m.type === "ready") { setAsr("ready"); setProgress(1); }
      else if (m.type === "init_error") setAsr("error");
      else {
        const p = pending.current.get(m.id);
        if (!p) return;
        pending.current.delete(m.id);
        if (m.type === "result") p[0](m.value); else p[1](new Error(m.detail));
      }
    };
    w.onerror = () => { setAsr((s) => (s === "loading" ? "error" : s)); for (const [, [, rej]] of pending.current) rej(new Error("worker_failed")); pending.current.clear(); };
    worker.current = w;
    return w;
  }, []);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);

  const call = useCallback(<T,>(msg: Job): Promise<T> => {
    const id = nextId.current++;
    return new Promise<T>((res, rej) => {
      pending.current.set(id, [res as (v: unknown) => void, rej]);
      // Copy, so the caller keeps its audio for replay and further scoring.
      const audio = (msg as { audio: Float32Array }).audio.slice();
      get().postMessage({ ...msg, audio, id } as ToSpeech, [audio.buffer]);
    });
  }, [get]);

  const loadAsr = useCallback(() => {
    if (asr === "loading" || asr === "ready") return;
    setAsr("loading"); setProgress(0);
    get().postMessage({ type: "init", model: ASR_MODEL } satisfies ToSpeech);
  }, [asr, get]);

  return {
    asr, progress, loadAsr,
    analyse: (audio: Float32Array) => call<Analysis>({ type: "analyse", audio }),
    transcribe: (audio: Float32Array, lang: Lang) => call<string>({ type: "transcribe", audio, lang }),
    score: (audio: Float32Array, lang: Lang, text: string) => call<WordScore[]>({ type: "score", audio, lang, text }),
    scoreMany: (audio: Float32Array, lang: Lang, texts: string[]) => call<WordScore[][]>({ type: "scoreMany", audio, lang, texts }),
  };
}
