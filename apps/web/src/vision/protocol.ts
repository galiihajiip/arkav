import type { Frame } from "@regain/vision";

export type Delegate = "GPU" | "CPU";
export type ModelKind = "hand" | "pose" | "face" | "object";

export type ToWorker =
  | { type: "init"; models: ModelKind[]; poseVariant: "lite" | "full"; delegate: Delegate }
  | { type: "frame"; bitmap: ImageBitmap; tMs: number };

export type FromWorker =
  | { type: "ready"; delegate: Delegate; loadMs: number }
  | { type: "result"; frame: Frame; inferMs: number }
  | { type: "error"; code: "model_load_failed" | "inference_failed"; detail: string };
