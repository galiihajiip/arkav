/** Text normalisation and word alignment for intelligibility (ASR transcript vs the target sentence). */

export type Lang = "id" | "en";

/** Lowercase, strip punctuation and accents, split hyphenated words ("jalan-jalan" → "jalan jalan"), collapse spaces. */
export function normalise(s: string): string {
  return s
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[-–—_/]/g, " ")
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const words = (s: string): string[] => { const n = normalise(s); return n ? n.split(" ") : []; };

export type WordStatus = "ok" | "sub" | "del";
export interface Alignment { target: { word: string; status: WordStatus; heard: string | null }[]; insertions: number; errors: number; wer: number }

/** Levenshtein alignment of heard words to target words (case/punctuation-insensitive). */
export function alignWords(target: string, heard: string): Alignment {
  const t = words(target), h = words(heard);
  const n = t.length, m = h.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (t[i - 1] === h[j - 1] ? 0 : 1));
  }
  const out: Alignment["target"] = [];
  let ins = 0, i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + (t[i - 1] === h[j - 1] ? 0 : 1)) {
      out.unshift({ word: t[i - 1]!, status: t[i - 1] === h[j - 1] ? "ok" : "sub", heard: h[j - 1]! }); i--; j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) { out.unshift({ word: t[i - 1]!, status: "del", heard: null }); i--; }
    else { ins++; j--; }
  }
  const errors = d[n]![m]!;
  return { target: out, insertions: ins, errors, wer: n ? errors / n : m ? 1 : 0 };
}

/** Character error rate (spaces ignored), for single words and short phrases. */
export function cer(target: string, heard: string): number {
  const a = [...normalise(target).replace(/ /g, "")], b = [...normalise(heard).replace(/ /g, "")];
  if (!a.length) return b.length ? 1 : 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]! / a.length;
}

/** Does the heard text contain any accepted answer (picture naming)? Whole-word match after normalisation. */
export function containsAnswer(heard: string, answers: string[]): boolean {
  const h = ` ${normalise(heard)} `;
  return answers.some((a) => h.includes(` ${normalise(a)} `));
}

/** Per-word confidence from teacher-forced token probabilities (see asr.ts): geometric mean of the word's tokens. */
export interface WordScore { word: string; score: number }
export function wordScores(tokens: { text: string; logp: number }[]): WordScore[] {
  const out: { word: string; lp: number[] }[] = [];
  for (const t of tokens) {
    const startsWord = /^\s/.test(t.text) || !out.length;
    const clean = t.text.replace(/\s+/g, "");
    if (!clean || /^[^\p{L}\p{N}]+$/u.test(clean)) continue; // punctuation tokens do not count
    if (startsWord) out.push({ word: clean, lp: [t.logp] });
    else { const w = out[out.length - 1]!; w.word += clean; w.lp.push(t.logp); }
  }
  return out.map((w) => ({ word: normalise(w.word), score: Math.exp(w.lp.reduce((a, b) => a + b, 0) / w.lp.length) }));
}

/**
 * Picture naming as closed-set recognition: each picture's name is scored against the audio (known-text scores); the
 * target counts as named when it is the best match and holds at least `minShare` of the total (so unrelated speech,
 * which scores every name about equally low, is not counted). Free ASR on single words is weak, especially in
 * Indonesian (BENCHMARK_REPORT §11).
 */
export function closedSetPick(scores: Record<string, number>, target: string, minShare = 0.4): { named: boolean; best: string; share: number } {
  const entries = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  const best = entries[0]?.[0] ?? "";
  const share = total > 0 ? (scores[target] ?? 0) / total : 0;
  return { named: best === target && share >= minShare, best, share };
}
