/**
 * M12 ADL engine on the VR-AOT "Move Can" avatar clip (CC BY 4.0; exported by ml/bench/export_adl_fixture.py with the
 * app's models: pose, hands and EfficientDet-Lite2 int8), plus synthetic cup-to-mouth and spoon movements.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ADL_TASKS, adlFeatures, adlTaskById, AdlTracker, locateObject, type Detection, type Frame, type P2, type PosePoint } from "../src";

interface Raw { t: number; pose: [number, number, number][] | null; hands: ([number, number][] | null)[]; handedness: (string | null)[]; objects: [string, number, number, number, number, number][] }
const fx = JSON.parse(gunzipSync(readFileSync(new URL("./fixtures/adl_move_can.json.gz", import.meta.url))).toString()) as { frames: Raw[] };
const toFrame = (r: Raw): Frame => ({
  tMs: r.t,
  pose: r.pose ? r.pose.map(([x, y, v]) => ({ x, y, visibility: v }) as PosePoint) : null,
  hands: [r.hands[0] as P2[] | null, r.hands[1] as P2[] | null],
  handedness: r.handedness.map((h) => (h === "Left" || h === "Right" ? h : null)) as Frame["handedness"],
});
const dets = (r: Raw): Detection[] => r.objects.map(([name, score, x, y, w, h]) => ({ name, score, box: [x, y, w, h] }));

describe("ADL engine on the avatar clip (move the can onto the box and back)", () => {
  it("finds the can before the movement, then counts two moves with reach, grasp, transport, release", () => {
    const task = adlTaskById("adl_move_object")!;
    const where = locateObject(task, fx.frames.slice(0, 45).map(dets));
    expect(where).not.toBeNull();
    expect(where!.at[0]).toBeCloseTo(0.53, 1);
    const tr = new AdlTracker(task, "right");
    tr.setObject(where!.at);
    const phases: string[] = [];
    for (const r of fx.frames) {
      const s = tr.push(toFrame(r));
      tr.observeObjects(dets(r));
      if (phases[phases.length - 1] !== s.phase) phases.push(`${s.phase}@${r.t}`);
    }
    console.info(phases.join(" "), JSON.stringify(tr.results));
    expect(tr.results).toHaveLength(2);
    for (const rep of tr.results) {
      expect(rep.success).toBe(true);
      expect(rep.reachMs).toBeGreaterThan(0);
      expect(rep.transportMs).toBeGreaterThan(300);
      expect(rep.pathRatio).toBeGreaterThanOrEqual(1);
    }
    expect(tr.results[0]!.startMs).toBeGreaterThan(2500);
    expect(tr.results[1]!.startMs).toBeGreaterThan(8000);
  });
});

describe("ADL engine at a slow tracker frame rate", () => {
  for (const step of [5, 8, 10]) {
    it(`still counts both moves at ${Math.round(30 / step)} fps (every ${step}th frame)`, () => {
      const task = adlTaskById("adl_move_object")!;
      const frames = fx.frames.filter((_, i) => i % step === 0);
      const where = locateObject(task, frames.slice(0, Math.ceil(90 / step)).map(dets));
      expect(where).not.toBeNull();
      const tr = new AdlTracker(task, "right");
      tr.setObject(where!.at);
      const ph: string[] = [];
      for (const r of frames) { const st = tr.push(toFrame(r)); tr.observeObjects(dets(r)); if (ph[ph.length - 1] !== st.phase) ph.push(`${st.phase}@${r.t}`); }
      expect(tr.results.filter((x) => x.success), ph.join(" ")).toHaveLength(2);
    });
  }
});

/** Synthetic seated person (shoulder width 0.2) whose right hand follows `path`; 30 fps. */
function synth(path: { to: P2; ms: number }[], start: P2): Frame[] {
  const frames: Frame[] = [];
  let t = 0, at = start;
  const push = (p: P2) => {
    const hand = Array.from({ length: 21 }, (_, i) => [p[0] + ((i % 5) - 2) * 0.004, p[1] + (Math.floor(i / 5) - 2) * 0.004] as P2);
    const pose: PosePoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    pose[11] = { x: 0.6, y: 0.5, visibility: 0.9 }; pose[12] = { x: 0.4, y: 0.5, visibility: 0.9 };
    pose[9] = { x: 0.48, y: 0.38, visibility: 0.9 }; pose[10] = { x: 0.52, y: 0.38, visibility: 0.9 };
    pose[16] = { x: p[0] - 0.02, y: p[1] + 0.03, visibility: 0.9 }; pose[14] = { x: 0.36, y: 0.65, visibility: 0.9 };
    frames.push({ tMs: t, pose, hands: [hand, null], handedness: ["Right", null] });
    t += 33;
  };
  for (const seg of path) {
    const n = Math.max(1, Math.round(seg.ms / 33));
    for (let i = 1; i <= n; i++) {
      const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / n); // smooth (minimum-jerk-like) profile
      push([at[0] + (seg.to[0] - at[0]) * u, at[1] + (seg.to[1] - at[1]) * u]);
    }
    at = seg.to;
  }
  return frames;
}

describe("ADL engine on synthetic movements", () => {
  const rest: P2 = [0.4, 0.82], cup: P2 = [0.47, 0.75], mouth: P2 = [0.5, 0.42], half: P2 = [0.48, 0.66];
  it("cup to the mouth: two drinks succeed, a lift that stops halfway does not", () => {
    const drink = [{ to: cup, ms: 900 }, { to: cup, ms: 600 }, { to: mouth, ms: 1100 }, { to: mouth, ms: 700 }, { to: cup, ms: 1100 }, { to: cup, ms: 700 }, { to: rest, ms: 800 }, { to: rest, ms: 700 }];
    const short = [{ to: cup, ms: 900 }, { to: cup, ms: 600 }, { to: half, ms: 900 }, { to: half, ms: 600 }, { to: cup, ms: 900 }, { to: cup, ms: 700 }];
    const tr = new AdlTracker(adlTaskById("adl_cup_to_mouth")!, "right");
    tr.setObject(cup);
    const phases = new Set<string>();
    for (const f of synth([{ to: rest, ms: 800 }, ...drink, ...drink, ...short], rest)) phases.add(tr.push(f).phase);
    expect([...phases]).toEqual(expect.arrayContaining(["rest", "reach", "grasp", "transport", "goal", "return"]));
    expect(tr.results.map((r) => r.success)).toEqual([true, true, false]);
    const r = tr.results[0]!;
    expect(r.goalMs).toBeGreaterThan(400);
    expect(r.transportMs).toBeGreaterThan(300); // ends on entering the mouth zone (1.1 shoulder widths)
    expect(r.peaks).toBe(1); // one smooth lift
    expect(r.pathRatio).toBeCloseTo(1, 1);
    expect(adlFeatures(r)).toMatchObject({ success: 1, peaks: 1 });
  });
  it("spoon: scoop in the bowl, to the mouth, back to the bowl; the bowl stays put", () => {
    const bowl: P2 = [0.47, 0.78];
    const scoop = [{ to: bowl, ms: 500 }, { to: mouth, ms: 1100 }, { to: mouth, ms: 500 }, { to: bowl, ms: 1100 }];
    const tr = new AdlTracker(adlTaskById("adl_spoon_scoop")!, "right");
    tr.setObject(bowl);
    for (const f of synth([{ to: rest, ms: 800 }, { to: bowl, ms: 900 }, ...scoop, ...scoop, { to: bowl, ms: 600 }], rest)) tr.push(f);
    expect(tr.results.length).toBe(2);
    expect(tr.results.every((r) => r.success)).toBe(true);
    expect(tr.objectAt).toEqual(bowl);
  });
  it("a hand resting next to the object, or a small fidget, is not a grasp", () => {
    const tr = new AdlTracker(adlTaskById("adl_move_object")!, "right");
    tr.setObject(cup);
    for (const f of synth([{ to: [0.45, 0.76], ms: 900 }, { to: [0.45, 0.76], ms: 900 }, { to: [0.46, 0.75], ms: 300 }, { to: [0.46, 0.75], ms: 900 }], [0.45, 0.76])) tr.push(f);
    expect(tr.results).toHaveLength(0);
  });
  it("tasks are versioned with bilingual text and safety copy", () => {
    expect(ADL_TASKS.map((t) => t.id)).toEqual(["adl_cup_to_mouth", "adl_spoon_scoop", "adl_move_object"]);
    for (const t of ADL_TASKS) for (const k of ["title", "instruction", "setup", "safety"] as const) expect(t[k].id && t[k].en).toBeTruthy();
    const file = new URL("./fixtures/adl_tasks.snapshot.json", import.meta.url);
    const now = JSON.stringify(ADL_TASKS, null, 1) + "\n";
    if (process.env.REGAIN_UPDATE_SNAPSHOT === "1") writeFileSync(file, now);
    expect(readFileSync(file, "utf8")).toBe(now);
  });
});
