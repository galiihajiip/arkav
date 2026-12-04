import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { P2 } from "../src/geometry";
import type { Frame, PosePoint } from "../src/types";

export interface FixtureClip {
  clip: string; exercise: number; complete: boolean; frames: Frame[]; expected: Record<string, number | null>;
}

interface RawClip {
  clip: string; exercise: number; complete: boolean; t_ms: number[]; pose_idx: number[];
  pose: (number | null)[]; hands: (number | null)[]; expected: Record<string, number | null>;
}

const n = (v: number | null | undefined) => (v === null || v === undefined ? NaN : v);

export function loadClips(): FixtureClip[] {
  const raw = JSON.parse(gunzipSync(readFileSync(new URL("./fixtures/clips.json.gz", import.meta.url))).toString()) as {
    clips: RawClip[];
  };
  return raw.clips.map((c) => {
    const P = c.pose_idx.length;
    const frames: Frame[] = c.t_ms.map((t, i) => {
      const pose: (PosePoint | undefined)[] = [];
      let any = false;
      c.pose_idx.forEach((idx, j) => {
        const o = (i * P + j) * 3;
        const x = n(c.pose[o]), y = n(c.pose[o + 1]), v = n(c.pose[o + 2]);
        if (Number.isFinite(x)) any = true;
        pose[idx] = { x, y, visibility: v };
      });
      const hand = (s: number): P2[] | null => {
        const pts: P2[] = [];
        for (let l = 0; l < 21; l++) {
          const o = ((i * 2 + s) * 21 + l) * 2;
          pts.push([n(c.hands[o]), n(c.hands[o + 1])]);
        }
        return Number.isFinite(pts[0]![0]) ? pts : null;
      };
      return { tMs: t, pose: any ? pose : null, hands: [hand(0), hand(1)] };
    });
    return { clip: c.clip, exercise: c.exercise, complete: c.complete, frames, expected: c.expected };
  });
}
