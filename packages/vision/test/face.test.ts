import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  compareToBaseline, FACE_FEATURES, FACE_MOVES, FaceExerciseRunner, faceFeatures, faceQuality, imageStats, summariseCapture,
  type Capture, type FaceObs, type P2,
} from "../src";

const fx = JSON.parse(readFileSync(new URL("./fixtures/face_parity.json", import.meta.url), "utf8")) as {
  cases: { image: string; aspect: number; points: number[][]; blend: Record<string, number>; expected: Record<string, number> }[];
};

describe("face features: parity with the Python benchmark (real photos)", () => {
  it.each(fx.cases.map((c) => [c.image, c] as const))("%s", (_, c) => {
    const f = faceFeatures(c.points.map((p) => [p[0]!, p[1]!] as P2), c.aspect, c.blend);
    for (const k of [...FACE_FEATURES, "yaw"] as const) expect(f[k]).toBeCloseTo(c.expected[k]!, 9);
  });
});

const base = fx.cases[3]!; // a non-stroke photo
// The dataset photo is cropped tightly to the face; shrink it toward the centre like a webcam frame with margins.
const framed = base.points.map((p) => [0.5 + (p[0]! - 0.5) * 0.6, 0.5 + (p[1]! - 0.5) * 0.6] as P2);
const obs = (over: Partial<FaceObs> = {}): FaceObs => ({ points: framed, blend: base.blend, count: 1, aspect: base.aspect, ...over });
const rotate = (pts: readonly P2[], deg: number): P2[] => {
  const a = (deg * Math.PI) / 180, cx = 0.5, cy = 0.5;
  return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as P2);
};

describe("face quality guard (the right hint for each problem)", () => {
  it("good frame → no hint", () => expect(faceQuality({ face: obs(), brightness: 0.5, sharpness: 0.05 })).toBeNull());
  it("no face", () => expect(faceQuality({ face: null })).toBe("no_face"));
  it("two faces", () => expect(faceQuality({ face: obs({ count: 2 }) })).toBe("multi_face"));
  it("dim light", () => expect(faceQuality({ face: obs(), brightness: 0.1 })).toBe("too_dark"));
  it("tilted head", () => expect(faceQuality({ face: obs({ points: rotate(obs().points, 25) }) })).toBe("tilt_head"));
  it("turned head", () => {
    // Shift the nose tip sideways by half an eye distance: a strongly turned head.
    const p = obs().points.map((q) => [...q] as [number, number]);
    const iod = Math.abs(p[263]![0] - p[33]![0]) * 0.75;
    p[1] = [p[1]![0] + iod * 0.5, p[1]![1]];
    expect(faceQuality({ face: obs({ points: p }) })).toBe("turn_head");
  });
  it("partial occlusion / face cut by the frame edge", () => {
    expect(faceQuality({ face: obs({ points: obs().points.map(([x, y]) => [x + 0.7, y] as P2) }) })).toBe("face_out_of_frame");
  });
  it("blur", () => expect(faceQuality({ face: obs(), brightness: 0.5, sharpness: 0.001 })).toBe("blurry"));
  it("image stats: a flat dark image is dark and not sharp; a checkerboard is sharp", () => {
    const flat = new Uint8ClampedArray(16 * 16 * 4).fill(20);
    const s1 = imageStats(flat, 16, 16);
    expect(s1.brightness).toBeLessThan(0.1); expect(s1.sharpness).toBeLessThan(0.001);
    const chk = new Uint8ClampedArray(16 * 16 * 4).map((_, i) => ((Math.floor(i / 4) % 16) + Math.floor(i / 64)) % 2 ? 255 : 0);
    expect(imageStats(chk, 16, 16).sharpness).toBeGreaterThan(0.5);
  });
});

describe("personal baseline", () => {
  const cap = (mouth: number, eye = 0.02): Capture => ({ mouth_v: mouth, eye, bs_frown: 0.05, bs_cheek: 0.05, brow: 0.02 });
  const baseline = { neutral: [cap(0.02), cap(0.025), cap(0.018)], smile: [cap(0.03), cap(0.035), cap(0.028)] };
  it("first check has nothing to compare with", () => expect(compareToBaseline({ neutral: cap(0.02) }, {}).level).toBe("first"));
  it("ordinary day-to-day variation is similar", () => {
    expect(compareToBaseline({ neutral: cap(0.03), smile: cap(0.04) }, baseline).level).toBe("similar");
  });
  it("a large new mouth droop in two expressions is much different, and names the driver", () => {
    const r = compareToBaseline({ neutral: cap(0.15), smile: cap(0.2) }, baseline);
    expect(r.level).toBe("much_different");
    expect(r.drivers[0]!.feature).toBe("mouth_v");
  });
  it("a change in one expression only is 'different', not an emergency", () => {
    expect(compareToBaseline({ neutral: cap(0.15), smile: cap(0.035) }, baseline).level).toBe("different");
  });
  it("fewer baseline checks widen the band (more uncertainty)", () => {
    const one = compareToBaseline({ neutral: cap(0.06) }, { neutral: [cap(0.02)] });
    const many = compareToBaseline({ neutral: cap(0.06) }, { neutral: [cap(0.02), cap(0.02), cap(0.02), cap(0.02), cap(0.02), cap(0.02)] });
    expect(one.maxZ).toBeLessThan(many.maxZ);
  });
  it("summarises a capture window robustly (median)", () => {
    const f = faceFeatures(obs().points, base.aspect, base.blend);
    const c = summariseCapture([f, { ...f, mouth_v: 9 }, f]);
    expect(c.mouth_v).toBeCloseTo(f.mouth_v, 12);
  });
});

describe("face exercise with symmetry meter", () => {
  it("counts smiles and reports how the weaker side keeps up with the healthier side", () => {
    const r = new FaceExerciseRunner(FACE_MOVES.face_smile!, { rest: 0.05, target: 0.7 }, "right");
    let t = 0, last;
    for (let rep = 0; rep < 3; rep++) {
      for (let i = 0; i < 20; i++) last = r.push({ mouthSmileLeft: 0.02, mouthSmileRight: 0.02 }, (t += 50));
      for (let i = 0; i < 30; i++) last = r.push({ mouthSmileLeft: 0.8, mouthSmileRight: 0.4 }, (t += 50));
      for (let i = 0; i < 20; i++) last = r.push({ mouthSmileLeft: 0.02, mouthSmileRight: 0.02 }, (t += 50));
    }
    expect(last!.reps).toBe(3);
  });
  it("live symmetry = weaker ÷ healthier side", () => {
    const r = new FaceExerciseRunner(FACE_MOVES.face_smile!, { rest: 0.05, target: 0.7 }, "right");
    expect(r.push({ mouthSmileLeft: 0.8, mouthSmileRight: 0.4 }, 0).symmetry).toBeCloseTo(0.5, 9);
  });
});
