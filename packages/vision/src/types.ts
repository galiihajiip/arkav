import type { P2 } from "./geometry";

/** MediaPipe Pose landmark indices used by REGAIN. */
export const POSE = {
  L_SHOULDER: 11, R_SHOULDER: 12, L_ELBOW: 13, R_ELBOW: 14, L_WRIST: 15, R_WRIST: 16, L_HIP: 23, R_HIP: 24,
} as const;

/** MediaPipe Hand landmark indices. */
export const HAND = { WRIST: 0, THUMB_TIP: 4, INDEX_TIP: 8, MIDDLE_MCP: 9, MIDDLE_TIP: 12, RING_TIP: 16, PINKY_TIP: 20 } as const;

export interface PosePoint { x: number; y: number; visibility: number }

/** One processed camera frame. Missing detections are `null`. Coordinates are normalised image coordinates. */
export interface Frame {
  tMs: number;
  /** 33 pose landmarks (sparse arrays allowed: only the indices REGAIN uses must be present). */
  pose: (PosePoint | undefined)[] | null;
  /** Up to two hands, each 21 points; slot order as returned by the detector. */
  hands: [(readonly P2[]) | null, (readonly P2[]) | null];
  handedness?: [("Left" | "Right") | null, ("Left" | "Right") | null];
  /** Face Landmarker output (face module). */
  face?: import("./face").FaceObs | null;
  /** Object Detector output (ADL tasks): only on frames where it ran (it runs a few times per second). */
  objects?: { name: string; score: number; box: [number, number, number, number] }[];
}
