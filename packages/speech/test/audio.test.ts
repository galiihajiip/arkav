import { describe, expect, it } from "vitest";
import { dbfs, Endpointer, pitch, resampleTo16k } from "../src";

describe("audio", () => {
  it("48 kHz → 16 kHz keeps a 220 Hz tone and removes a 12 kHz one", () => {
    const sr = 48000;
    const tone = (f: number) => Float32Array.from({ length: sr }, (_, i) => 0.4 * Math.sin((2 * Math.PI * f * i) / sr));
    const a = resampleTo16k(tone(220), sr);
    expect(a.length).toBe(16000);
    const p = pitch(a, 16000).filter((f) => f.f0 > 0);
    expect(p[Math.floor(p.length / 2)]!.f0).toBeCloseTo(220, 0);
    expect(dbfs(a.subarray(1000, 15000))).toBeCloseTo(dbfs(tone(220)), 0);
    expect(dbfs(resampleTo16k(tone(12000), sr).subarray(1000, 15000))).toBeLessThan(-40);
    const b = resampleTo16k(tone(220), 44100);
    expect(b.length).toBe(Math.floor(48000 / (44100 / 16000)));
  });
  it("dBFS of silence and of a full-scale sine", () => {
    expect(dbfs(new Float32Array(100))).toBe(-100);
    expect(dbfs(Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 7)))).toBeCloseTo(-3.01, 1);
  });
  it("end-pointing: waits for speech, then stops after the silence window", () => {
    const e = new Endpointer(-60, 1.0);
    expect(e.push(-58, 0.1)).toBe("wait");
    expect(e.push(-30, 0.5)).toBe("speech");
    expect(e.push(-58, 1.0)).toBe("speech");
    expect(e.push(-58, 1.9)).toBe("speech");
    expect(e.push(-58, 2.05)).toBe("stop");
  });
});
