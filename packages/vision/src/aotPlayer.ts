/** Exemplar library records (generated into aotLibrary.ts) and their conversion into frames / trajectories. */
import { aotFeatures, aotTrajectory, type AotKind } from "./aot";
import type { P2 } from "./geometry";
import type { Side } from "./signals";
import type { Frame } from "./types";

/** Pose landmark indices stored per exemplar frame (nose for the head, shoulders, elbows, wrists, hips). */
export const AOT_POSE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24] as const;

export interface AotExemplarData {
  id: string;
  title: { id: string; en: string };
  side: Side;
  kind: AotKind;
  /** Where the movement comes from (shown to the user as the exemplar's source). */
  source: string;
  licence: string;
  /** Served path of the exemplar video, or null (landmarks only, drawn as a figure). */
  video: string | null;
  fps: number;
  tMs: number[];
  /** frames × AOT_POSE_IDX.length × (x, y, visibility), null where not detected. */
  pose: (number | null)[];
  /** frames × 2 × 21 × (x, y). */
  hands: (number | null)[];
  handLabel: number[];
}

export function exemplarFrames(d: AotExemplarData): Frame[] {
  const np = AOT_POSE_IDX.length;
  return d.tMs.map((t, i) => {
    const pose: Frame["pose"] = [];
    AOT_POSE_IDX.forEach((k, j) => {
      const o = (i * np + j) * 3, x = d.pose[o], y = d.pose[o + 1];
      pose[k] = x == null || y == null ? undefined : { x, y, visibility: d.pose[o + 2] ?? 0 };
    });
    const hand = (h: number): readonly P2[] | null => {
      const o = (i * 2 + h) * 42;
      if (d.hands[o] == null) return null;
      return Array.from({ length: 21 }, (_, k) => [d.hands[o + 2 * k]!, d.hands[o + 2 * k + 1]!] as P2);
    };
    const lab = (h: number) => (d.handLabel[i * 2 + h] === 0 ? "Left" as const : d.handLabel[i * 2 + h] === 1 ? "Right" as const : null);
    return { tMs: t, pose, hands: [hand(0), hand(1)], handedness: [lab(0), lab(1)] };
  });
}

export const exemplarTrajectory = (d: AotExemplarData) =>
  aotTrajectory(exemplarFrames(d).map((f) => aotFeatures(f, d.side, d.kind)));
