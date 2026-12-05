/**
 * Acoustic metrics vs Praat (parselmouth) on synthetic fixtures (Praat KlattGrid vowels, Praat eSpeak speech; no
 * person). References: test/fixtures/reference.json from ml/bench/export_speech_fixtures.py.
 */
import { describe, expect, it } from "vitest";
import ref from "./fixtures/reference.json";
import { readWav } from "./wav";
import { ddkMetrics, intensity, pitch, voiceMetrics } from "../src/acoustics";

type Ref = (typeof ref.files)[keyof typeof ref.files] & Record<string, unknown>;
const files = Object.entries(ref.files) as [string, Ref][];

describe.each(files)("%s matches Praat", (name, r) => {
  const { x, sr } = readWav(new URL(`./fixtures/${name}.wav`, import.meta.url));
  const m = voiceMetrics(x, sr);
  it("pitch: median F0 within 1%, variability within 0.1 semitone, voicing within 1 point", () => {
    expect(Math.abs(m.f0Median! / r.f0_median! - 1)).toBeLessThan(0.01);
    expect(Math.abs(m.f0SdSt! - r.f0_sd_st!)).toBeLessThan(0.1);
    expect(Math.abs(m.voicedFraction - r.voiced_fraction)).toBeLessThan(0.01);
  });
  it("intensity: mean and variability within 0.2 dB", () => {
    expect(Math.abs(m.intensityMean - r.intensity_mean)).toBeLessThan(0.2);
    expect(Math.abs(m.intensitySd - r.intensity_sd)).toBeLessThan(0.2);
  });
  it("HNR within 2 dB (both saturated above 30 dB for clean synthetic vowels)", () => {
    if (r.hnr_mean! > 30) expect(m.hnrMean!).toBeGreaterThan(30);
    else expect(Math.abs(m.hnrMean! - r.hnr_mean!)).toBeLessThan(2);
  });
  it("maximum phonation time within 30 ms; syllable nuclei and pauses identical", () => {
    expect(Math.abs(m.mpt - r.mpt)).toBeLessThan(0.03);
    expect(m.syllables).toBe(r.syllables);
    expect(m.pauses).toBe(r.pauses);
    expect(Math.abs(m.speakingS - r.speaking_s)).toBeLessThan(0.02);
  });
});

describe("ground truth of the synthetic files", () => {
  it("sustained vowels: MPT and F0 as synthesised", () => {
    const a = voiceMetrics(...Object.values(readWav(new URL("./fixtures/vowel_male.wav", import.meta.url))) as [Float32Array, number]);
    expect(a.mpt).toBeCloseTo(3.0, 1);
    expect(a.f0Median).toBeCloseTo(120, 0);
  });
  it("pa-ta-ka ×4: 12 syllables, a steady rate", () => {
    const { x, sr } = readWav(new URL("./fixtures/ddk_id.wav", import.meta.url));
    const d = ddkMetrics(voiceMetrics(x, sr).syllableTimes);
    expect(d.syllables).toBe(12);
    expect(d.rate!).toBeGreaterThan(2);
    expect(d.regularityCv!).toBeLessThan(0.35);
  });
});

describe("edge cases", () => {
  const sr = 16000;
  it("silence: no pitch, no syllables, no rates", () => {
    const m = voiceMetrics(new Float32Array(sr * 2), sr);
    expect(m.f0Median).toBeNull();
    expect(m.syllables).toBe(0);
    expect(m.speechRate).toBeNull();
    expect(m.mpt).toBe(0);
  });
  it("a pure 200 Hz tone is 200 Hz and fully voiced", () => {
    const x = Float32Array.from({ length: sr }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 200 * i) / sr));
    const p = pitch(x, sr).filter((f) => f.f0 > 0);
    expect(p.length).toBeGreaterThan(80);
    for (const f of p) expect(f.f0).toBeCloseTo(200, 0);
  });
  it("intensity rises 6 dB when the amplitude doubles", () => {
    const tone = (a: number) => Float32Array.from({ length: sr }, (_, i) => a * Math.sin((2 * Math.PI * 150 * i) / sr));
    const mid = (v: { db: number }[]) => v[Math.floor(v.length / 2)]!.db;
    expect(mid(intensity(tone(0.2), sr)) - mid(intensity(tone(0.1), sr))).toBeCloseTo(6.02, 1);
  });
  it("DDK: perfectly regular taps have CV 0; fewer than 3 syllables give no rate", () => {
    expect(ddkMetrics([0, 0.2, 0.4, 0.6, 0.8]).regularityCv).toBeCloseTo(0, 6);
    expect(ddkMetrics([0, 0.2, 0.4, 0.6, 0.8]).rate).toBeCloseTo(5, 6);
    expect(ddkMetrics([0, 0.2]).rate).toBeNull();
  });
});
