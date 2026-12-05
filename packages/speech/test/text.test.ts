import { describe, expect, it } from "vitest";
import { alignWords, cer, closedSetPick, containsAnswer, normalise, scoreMelody, wordScores, type PitchFrame } from "../src";

describe("text", () => {
  it("normalises case, punctuation, hyphens and accents", () => {
    expect(normalise("Saya ingin jalan-jalan ke taman!")).toBe("saya ingin jalan jalan ke taman");
    expect(normalise("  Café, déjà-vu… ")).toBe("cafe deja vu");
  });
  it("aligns words: substitutions, deletions, insertions and WER", () => {
    const a = alignWords("Saya mau minum air putih.", "saya mau minum air");
    expect(a.target.map((w) => w.status)).toEqual(["ok", "ok", "ok", "ok", "del"]);
    expect(a.wer).toBeCloseTo(0.2);
    const b = alignWords("aku sayang kamu", "aku sayang sekali kamu");
    expect(b.insertions).toBe(1);
    expect(b.target.every((w) => w.status === "ok")).toBe(true);
    const c = alignWords("terima kasih", "terima kasur");
    expect(c.target[1]).toEqual({ word: "kasih", status: "sub", heard: "kasur" });
    expect(alignWords("", "").wer).toBe(0);
  });
  it("CER and picture answers", () => {
    expect(cer("pisang", "pisang")).toBe(0);
    expect(cer("pisang", "pisan")).toBeCloseTo(1 / 6);
    expect(containsAnswer("Itu jam weker.", ["jam", "weker"])).toBe(true);
    expect(containsAnswer("pisangnya", ["pisang"])).toBe(false);
  });
  it("word scores: geometric mean of the word's tokens; punctuation ignored", () => {
    const s = wordScores([{ text: " Ter", logp: Math.log(0.5) }, { text: "ima", logp: Math.log(0.5) }, { text: " kas", logp: Math.log(0.9) }, { text: "ih", logp: Math.log(0.1) }, { text: ".", logp: -9 }]);
    expect(s.map((w) => w.word)).toEqual(["terima", "kasih"]);
    expect(s[0]!.score).toBeCloseTo(0.5);
    expect(s[1]!.score).toBeCloseTo(0.3);
  });
});

describe("picture naming (closed set)", () => {
  it("counts the target when it clearly wins; not when speech matches nothing in particular", () => {
    expect(closedSetPick({ apple: 0.06, cat: 0.01, book: 0.01, key: 0 }, "apple")).toMatchObject({ named: true, best: "apple" });
    expect(closedSetPick({ apple: 0.01, cat: 0.01, book: 0.01, key: 0.01 }, "apple").named).toBe(false);
    expect(closedSetPick({ apple: 0.02, banana: 0.3 }, "apple")).toMatchObject({ named: false, best: "banana" });
    expect(closedSetPick({}, "apple").named).toBe(false);
  });
});

describe("melody", () => {
  const frames = (notes: number[], beat = 0.7): PitchFrame[] => {
    const out: PitchFrame[] = [];
    for (let t = 0; t < notes.length * beat + 0.5; t += 0.01) {
      const i = Math.floor((t - 0.2) / beat);
      const on = i >= 0 && i < notes.length && (t - 0.2) % beat < beat * 0.7;
      out.push({ t, f0: on ? notes[i]! : 0, r: on ? 0.9 : 0 });
    }
    return out;
  };
  it("high/low relative to the person's own pitch, on the beat", () => {
    const p = frames([150, 200, 200, 150, 150]);
    const r = scoreMelody(p, [0.25, 0.95, 1.65, 2.35, 3.05], ["L", "H", "H", "L", "L"], 700);
    expect(r.pitchMatch).toBe(1);
    expect(r.onBeat).toBe(1);
  });
  it("a monotone voice matches nothing; late syllables are off the beat", () => {
    const r = scoreMelody(frames([150, 150, 151, 150, 150]), [0.25, 1.3, 1.65, 2.35, 3.05], ["L", "H", "H", "L", "L"], 700);
    expect(r.pitchMatch).toBe(0);
    expect(r.onBeat).toBeLessThan(1);
  });
});
