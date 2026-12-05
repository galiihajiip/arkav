/**
 * BM-ASR-1 + BM-PHRASE-1 (Block 11): on-device Whisper (transformers.js, q8) as used by the app.
 *
 * 1. TORGO (English; 8 dysarthric, 7 control speakers): free-recognition WER per group/speaker/severity, and
 *    known-text scoring: score each utterance with its own prompt (matched) and with another prompt (mismatched).
 *    - matched vs mismatched AUC per group: can the score tell the intended phrase from a wrong one?
 *    - speaker-level: does the matched score separate dysarthric from control speakers (leave nothing to train: the
 *      scorer has no fitted parameters, so the whole set is a held-out test)?
 * 2. Synthetic Indonesian/English (macOS TTS, local only, ml/cache/tts): WER and matched/mismatched AUC at two rates,
 *    clean and with noise at 10 dB SNR. Clean synthetic speech, not patients: a sanity check for Indonesian.
 *
 * Usage (from the repo root): pnpm --filter @regain/speech exec tsx ../../ml/bench/bm_asr1.ts [--models tiny,base] [--per 12]
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createAsr } from "../../packages/speech/src/asr";
import { alignWords, cer, words, type Lang } from "../../packages/speech/src/text";

const ROOT = resolve(__dirname, "../..");
const OUT = join(ROOT, "docs/benchmark/results/bm_asr1");
const TORGO = join(ROOT, "references/datasets/dysarthria-torgo-kaggle");
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith("--") ? [a.slice(2), all[i + 1]] : null)).filter(Boolean) as [string, string][]);
const MODELS = (args.models ?? "tiny,base").split(",");
const PER = Number(args.per ?? 12); // words and sentences per speaker (each)
// Severity as documented for TORGO (Rudzicz et al., 2012).
const SEVERITY: Record<string, string> = { F01: "severe", M01: "severe", M02: "severe", M04: "severe", M05: "moderate", F03: "mild", F04: "mild", M03: "mild" };

function readWav(path: string): Float32Array {
  const b = readFileSync(path);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let off = 12, sr = 16000, ch = 1, data: [number, number] | null = null;
  while (off + 8 <= b.length) {
    const id = b.toString("ascii", off, off + 4), size = dv.getUint32(off + 4, true);
    if (id === "fmt ") { ch = dv.getUint16(off + 10, true); sr = dv.getUint32(off + 12, true); }
    if (id === "data") data = [off + 8, Math.min(size, b.length - off - 8)];
    off += 8 + size + (size & 1);
  }
  const n = Math.floor(data![1] / 2 / ch);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = dv.getInt16(data![0] + i * 2 * ch, true) / 32768;
  if (sr === 16000) return x;
  const m = Math.floor((n * 16000) / sr), y = new Float32Array(m);
  for (let i = 0; i < m; i++) { const t = (i * sr) / 16000, k = Math.floor(t), f = t - k; y[i] = (x[k] ?? 0) * (1 - f) + (x[k + 1] ?? 0) * f; }
  return y;
}

// Deterministic PRNG for sampling and noise.
let seed = 11;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };

function auc(pos: number[], neg: number[]): number {
  let s = 0;
  for (const p of pos) for (const q of neg) s += p > q ? 1 : p === q ? 0.5 : 0;
  return pos.length && neg.length ? s / (pos.length * neg.length) : NaN;
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function addNoise(x: Float32Array, snrDb: number): Float32Array {
  const p = mean(Array.from(x, (v) => v * v));
  const sd = Math.sqrt(p / 10 ** (snrDb / 10));
  return Float32Array.from(x, (v) => v + sd * Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()));
}

interface Utt { file: string; text: string; speaker: string; group: string; kind: "word" | "sentence"; lang: Lang; variant?: string }

function torgo(): Utt[] {
  const csv = readFileSync(join(TORGO, "data_with_path.csv"), "utf8").split(/\r?\n/).slice(1).filter(Boolean); // CRLF file
  const rows: Utt[] = [];
  for (const line of csv) {
    const m = line.match(/^(\w+),(Yes|No),([^,]+\.wav),[^,]+\.txt,(.*)$/);
    if (!m) continue;
    const text = m[4]!.replace(/^"|"$/g, "").trim();
    if (!text || text.startsWith("[") || /xxx|\.jpg/i.test(text) || !/[a-z]/i.test(text)) continue;
    const file = m[3]!.replace("/kaggle/input/dysarthria-and-nondysarthria-speech-dataset/", TORGO + "/");
    const speaker = file.match(/\/((?:F|M)C?\d\d)\//)![1]!;
    const n = words(text).length;
    rows.push({ file, text, speaker, group: m[2] === "Yes" ? "dysarthric" : "control", kind: n === 1 ? "word" : "sentence", lang: "en" });
  }
  const out: Utt[] = [];
  for (const spk of [...new Set(rows.map((r) => r.speaker))].sort()) {
    for (const kind of ["word", "sentence"] as const) {
      const pool = shuffle(rows.filter((r) => r.speaker === spk && r.kind === kind && (kind === "word" || words(r.text).length >= 3)));
      const seen = new Set<string>();
      for (const r of pool) { if (seen.has(r.text.toLowerCase()) || !existsSync(r.file)) continue; seen.add(r.text.toLowerCase()); out.push(r); if (seen.size >= PER) break; }
    }
  }
  return out;
}

function tts(): Utt[] {
  const dir = join(ROOT, "ml/cache/tts");
  if (!existsSync(join(dir, "index.json"))) return [];
  const idx = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as { file: string; lang: Lang; text: string; rate: number }[];
  return idx.map((r) => ({ file: join(dir, r.file), text: r.text, speaker: `tts_${r.lang}`, group: `tts_${r.lang}`, kind: words(r.text).length === 1 ? "word" : "sentence", lang: r.lang, variant: `rate${r.rate}` }));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const T = torgo(), S = tts();
  console.log(`TORGO ${T.length} utterances, TTS ${S.length} files`);
  const summary: Record<string, unknown> = { torgo_utterances: T.length, tts_files: S.length, per_speaker_each: PER, models: {} };
  const rowsOut: string[] = ["model,set,speaker,group,severity,kind,variant,target,heard,wer,cer,matched,mismatched"];
  for (const name of MODELS) {
    const t0 = Date.now();
    const asr = await createAsr({ model: `onnx-community/whisper-${name}` });
    const loadMs = Date.now() - t0;
    const res: { u: Utt; wer: number; cer: number; matched: number; mismatched: number; ms: number; dur: number }[] = [];
    const sets: [Utt[], string][] = [[T, "torgo"], [S, "tts"]];
    for (const [set, label] of sets) {
      for (const [i, u] of set.entries()) {
        const variants: [string, Float32Array][] = [];
        const x = readWav(u.file);
        variants.push([u.variant ?? "clean", x]);
        if (label === "tts") variants.push([`${u.variant}_snr10`, addNoise(x, 10)]);
        // A different prompt of the same kind and language (the "wrong phrase").
        const others = set.filter((o) => o.kind === u.kind && o.lang === u.lang && words(o.text).join(" ") !== words(u.text).join(" "));
        const wrong = others[Math.floor(rnd() * others.length)]!;
        for (const [variant, audio] of variants) {
          const t1 = Date.now();
          const heard = await asr.transcribe(audio, u.lang);
          const ms = Date.now() - t1;
          const w = alignWords(u.text, heard).wer;
          const m = mean((await asr.scoreText(audio, u.lang, u.text)).map((s) => s.score));
          const mm = mean((await asr.scoreText(audio, u.lang, wrong.text)).map((s) => s.score));
          const uu = { ...u, variant };
          const c = Math.min(1, cer(u.text, heard));
          res.push({ u: uu, wer: w, cer: c, matched: m, mismatched: mm, ms, dur: audio.length / 16000 });
          rowsOut.push([name, label, u.speaker, u.group, SEVERITY[u.speaker] ?? (u.group === "control" ? "control" : ""), u.kind, variant, JSON.stringify(u.text), JSON.stringify(heard), r3(w), r3(Math.min(1, cer(u.text, heard))), r3(m), r3(mm)].join(","));
        }
        if (i % 40 === 0) console.log(name, label, i, "/", set.length);
      }
    }
    const pick = (f: (r: (typeof res)[number]) => boolean) => res.filter(f);
    const group = (rs: typeof res) => ({
      n: rs.length,
      wer: r3(mean(rs.map((r) => Math.min(1, r.wer)))),
      cer: r3(mean(rs.map((r) => r.cer))),
      exact: r3(rs.filter((r) => r.wer === 0).length / Math.max(1, rs.length)),
      matched_vs_wrong_auc: r3(auc(rs.map((r) => r.matched), rs.map((r) => r.mismatched))),
      matched_mean: r3(mean(rs.map((r) => r.matched))),
    });
    const tor = pick((r) => r.u.speaker[0] !== "t");
    const speakers = [...new Set(tor.map((r) => r.u.speaker))].sort();
    const perSpeaker = Object.fromEntries(speakers.map((s) => [s, { group: tor.find((r) => r.u.speaker === s)!.u.group, severity: SEVERITY[s] ?? "control", ...group(tor.filter((r) => r.u.speaker === s)) }]));
    const spk = Object.values(perSpeaker) as { group: string; matched_mean: number; wer: number }[];
    summary.models = {
      ...(summary.models as object),
      [name]: {
        load_ms: loadMs,
        real_time_factor: r3(mean(res.map((r) => r.ms / 1000 / r.dur))),
        torgo: {
          control: group(tor.filter((r) => r.u.group === "control")),
          dysarthric: group(tor.filter((r) => r.u.group === "dysarthric")),
          by_severity: Object.fromEntries(["mild", "moderate", "severe"].map((s) => [s, group(tor.filter((r) => SEVERITY[r.u.speaker] === s))])),
          by_kind: Object.fromEntries(["word", "sentence"].map((k) => [k, { control: group(tor.filter((r) => r.u.kind === k && r.u.group === "control")), dysarthric: group(tor.filter((r) => r.u.kind === k && r.u.group === "dysarthric")) }])),
          // Speaker level: a lower matched score for dysarthric speakers (no fitted parameters → no leakage).
          speaker_auc_matched_score: r3(auc(spk.filter((s) => s.group === "control").map((s) => s.matched_mean), spk.filter((s) => s.group === "dysarthric").map((s) => s.matched_mean))),
          speaker_auc_wer: r3(auc(spk.filter((s) => s.group === "dysarthric").map((s) => s.wer), spk.filter((s) => s.group === "control").map((s) => s.wer))),
          per_speaker: perSpeaker,
        },
        tts: Object.fromEntries(["id", "en"].flatMap((l) => ["clean", "snr10"].map((v) => [`${l}_${v}`, group(pick((r) => r.u.group === `tts_${l}` && (v === "clean" ? !r.u.variant!.includes("snr") : r.u.variant!.includes("snr"))))]))),
      },
    };
    console.log(name, JSON.stringify((summary.models as Record<string, { torgo: { control: unknown; dysarthric: unknown } }>)[name]!.torgo.control), JSON.stringify((summary.models as Record<string, { torgo: { dysarthric: unknown } }>)[name]!.torgo.dysarthric));
  }
  writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 1) + "\n");
  writeFileSync(join(OUT, "utterances.csv"), rowsOut.join("\n") + "\n");
  console.log("wrote", OUT);
}

void main();
