/**
 * On-device speech recognition with Whisper (transformers.js / ONNX Runtime): the same code runs in the browser worker
 * and in the Node benchmark (ml/bench/bm_asr1.mjs), so benchmark numbers are the app's numbers.
 *
 * Two uses:
 * - `transcribe`: free recognition, for intelligibility (words heard vs the target sentence) and picture naming.
 * - `scoreText`: known-text scoring. The target text is teacher-forced through the decoder and the probability of
 *   each target token given the audio is read out. Free ASR "auto-corrects" slurred words toward a plausible
 *   sentence; forced scoring instead shows how strongly the audio supports each intended word (ADR-0005, ADR-0014).
 */
import type { Lang } from "./text";
import { WHISPER_LANG } from "./content";
import { wordScores, type WordScore } from "./text";

// Loaded lazily so the module can be imported where transformers.js is not wanted (tests, main thread types).
type TF = typeof import("@huggingface/transformers");

export interface AsrOptions { model: string; device?: "wasm" | "webgpu" | "cpu"; localPath?: string; allowRemote?: boolean; wasmPaths?: string; progress?: (p: { status: string; file?: string; loaded?: number; total?: number }) => void }

export interface Asr {
  transcribe(audio: Float32Array, lang: Lang): Promise<string>;
  scoreText(audio: Float32Array, lang: Lang, text: string): Promise<WordScore[]>;
  /** Several candidate texts against one recording: the audio encoder runs once (closed-set naming). */
  scoreMany(audio: Float32Array, lang: Lang, texts: string[]): Promise<WordScore[][]>;
}

export async function createAsr(o: AsrOptions, tf?: TF): Promise<Asr> {
  const T = tf ?? (await import("@huggingface/transformers"));
  if (o.localPath !== undefined) { T.env.localModelPath = o.localPath; T.env.allowLocalModels = true; }
  if (o.allowRemote !== undefined) T.env.allowRemoteModels = o.allowRemote;
  if (o.wasmPaths && T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.wasmPaths = o.wasmPaths;
  const dtype = { encoder_model: "q8", decoder_model_merged: "q8" } as const;
  const cb = o.progress ? { progress_callback: o.progress } : {};
  const opts = { dtype, ...(o.device ? { device: o.device } : {}), ...cb } as Record<string, unknown>;
  const processor = await T.AutoProcessor.from_pretrained(o.model, cb as never);
  const tokenizer = await T.AutoTokenizer.from_pretrained(o.model, cb as never);
  const model = await T.WhisperForConditionalGeneration.from_pretrained(o.model, opts);

  async function features(audio: Float32Array) {
    return (await processor(audio)).input_features;
  }

  /** Encoder once, then one teacher-forced decoder pass per text spelling. */
  async function scoreAll(audio: Float32Array, lang: Lang, texts: string[]): Promise<WordScore[][]> {
    const input_features = await features(audio);
    // Run the audio encoder once (ONNX session directly), wrap its output for the decoder passes below.
    const session = (model as unknown as { sessions: { model: { run(f: object): Promise<{ last_hidden_state: unknown }> } } }).sessions.model;
    const raw = await session.run({ input_features: (input_features as unknown as { ort_tensor: unknown }).ort_tensor });
    const enc = new T.Tensor(raw.last_hidden_state as never);
    const prefix = tokenizer.encode(`<|startoftranscript|><|${lang}|><|transcribe|><|notimestamps|>`, { add_special_tokens: false }) as number[];
    const out: WordScore[][] = [];
    for (const text of texts) {
      // Whisper usually writes a sentence capitalised; score both spellings and keep the better one.
      const t = text.trim();
      const variants = [...new Set([t, t.toLowerCase(), t[0]!.toUpperCase() + t.slice(1).toLowerCase()])];
      let best: { total: number; tokens: { text: string; logp: number }[] } | null = null;
      for (const v of variants) {
        const target = tokenizer.encode(" " + v, { add_special_tokens: false }) as number[];
        const ids = [...prefix, ...target];
        const dec = new T.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
        const res = (await model({ encoder_outputs: enc, decoder_input_ids: dec } as never)) as { logits: { dims: number[]; data: Float32Array } };
        const V = res.logits.dims[2]!, L = res.logits.data;
        const tokens: { text: string; logp: number }[] = [];
        for (let i = prefix.length - 1; i < ids.length - 1; i++) {
          let mx = -Infinity;
          for (let k = 0; k < V; k++) mx = Math.max(mx, L[i * V + k]!);
          let s = 0;
          for (let k = 0; k < V; k++) s += Math.exp(L[i * V + k]! - mx);
          tokens.push({ text: tokenizer.decode([ids[i + 1]!]) as string, logp: L[i * V + ids[i + 1]!]! - mx - Math.log(s) });
        }
        const total = tokens.filter((x) => /[\p{L}\p{N}]/u.test(x.text)).reduce((a, x) => a + x.logp, 0);
        if (!best || total > best.total) best = { total, tokens };
      }
      out.push(wordScores(best!.tokens));
    }
    return out;
  }

  return {
    async transcribe(audio, lang) {
      const input_features = await features(audio);
      const out = (await model.generate({ inputs: input_features, language: WHISPER_LANG[lang], task: "transcribe", max_new_tokens: 64 } as never)) as unknown as { tolist(): bigint[][] } | bigint[][];
      const ids = Array.isArray(out) ? out[0]! : out.tolist()[0]!;
      return (tokenizer.decode(ids.map(Number), { skip_special_tokens: true }) as string).trim();
    },
    async scoreText(audio, lang, text) {
      return (await scoreAll(audio, lang, [text]))[0]!;
    },
    scoreMany: (audio, lang, texts) => scoreAll(audio, lang, texts),
  };
}
