/// <reference lib="webworker" />
// Runs MediaPipe Tasks off the main thread. Frames arrive as transferable ImageBitmaps; results go back as plain
// `Frame` objects that @regain/vision consumes. Video never leaves the device.
import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Frame } from "@regain/vision";
import type { Delegate, FromWorker, ToWorker } from "./protocol";

let hand: HandLandmarker | null = null;
let pose: PoseLandmarker | null = null;
let face: FaceLandmarker | null = null;
const post = (m: FromWorker) => (self as DedicatedWorkerGlobalScope).postMessage(m);
function closeAll() { hand?.close(); pose?.close(); face?.close(); hand = null; pose = null; face = null; }

async function create(models: ToWorker & { type: "init" }, delegate: Delegate) {
  // Module workers cannot importScripts, so use MediaPipe's ES-module WASM loader (useModule = true).
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe", true);
  const canvas = new OffscreenCanvas(1, 1); // GPU delegate needs a canvas in a worker
  const base = (asset: string) => ({ modelAssetPath: asset, delegate });
  if (models.models.includes("hand")) {
    hand = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: base("/models/hand_landmarker.task"), runningMode: "VIDEO", numHands: 2, canvas,
    });
  }
  if (models.models.includes("face")) {
    // Two faces so the quality guard can say "only one face, please" (someone else in view).
    face = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: base("/models/face_landmarker.task"), runningMode: "VIDEO", numFaces: 2, outputFaceBlendshapes: true, canvas,
    });
  }
  if (models.models.includes("pose")) {
    pose = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: base(`/models/pose_landmarker_${models.poseVariant}.task`), runningMode: "VIDEO", numPoses: 1, canvas,
    });
  }
}

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "init") {
    const t0 = performance.now();
    closeAll(); // re-init (e.g. adaptive switch to CPU)
    try {
      await create(msg, msg.delegate);
      post({ type: "ready", delegate: msg.delegate, loadMs: performance.now() - t0 });
    } catch (err) {
      if (msg.delegate === "GPU") {
        // Some devices/browsers lack WebGL2 in workers: fall back to CPU rather than failing.
        try {
          closeAll();
          await create(msg, "CPU");
          post({ type: "ready", delegate: "CPU", loadMs: performance.now() - t0 });
          return;
        } catch (err2) {
          post({ type: "error", code: "model_load_failed", detail: String(err2) });
          return;
        }
      }
      post({ type: "error", code: "model_load_failed", detail: String(err) });
    }
    return;
  }
  if (msg.type === "frame") {
    const t0 = performance.now();
    try {
      const frame: Frame = { tMs: msg.tMs, pose: null, hands: [null, null], handedness: [null, null] };
      if (pose) {
        const r = pose.detectForVideo(msg.bitmap, msg.tMs);
        const lm = r.landmarks[0];
        frame.pose = lm ? lm.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility ?? 1 })) : null;
      }
      if (face) {
        const r = face.detectForVideo(msg.bitmap, msg.tMs);
        const lm = r.faceLandmarks[0];
        frame.face = lm ? {
          points: lm.map((p) => [p.x, p.y] as const),
          blend: r.faceBlendshapes[0] ? Object.fromEntries(r.faceBlendshapes[0].categories.map((c) => [c.categoryName, c.score])) : null,
          count: r.faceLandmarks.length,
          aspect: msg.bitmap.width / msg.bitmap.height,
        } : null;
      }
      if (hand) {
        const r = hand.detectForVideo(msg.bitmap, msg.tMs);
        r.landmarks.slice(0, 2).forEach((lm, i) => {
          frame.hands[i as 0 | 1] = lm.map((p) => [p.x, p.y] as const);
          const label = r.handedness[i]?.[0]?.categoryName;
          frame.handedness![i as 0 | 1] = label === "Left" || label === "Right" ? label : null;
        });
      }
      post({ type: "result", frame, inferMs: performance.now() - t0 });
    } catch (err) {
      post({ type: "error", code: "inference_failed", detail: String(err) });
    } finally {
      msg.bitmap.close();
    }
  }
};
