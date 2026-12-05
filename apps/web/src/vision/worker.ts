/// <reference lib="webworker" />
// Runs MediaPipe Tasks off the main thread. Frames arrive as transferable ImageBitmaps; results go back as plain
// `Frame` objects that @regain/vision consumes. Video never leaves the device.
import { FaceLandmarker, FilesetResolver, HandLandmarker, ObjectDetector, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Frame } from "@regain/vision";
import type { Delegate, FromWorker, ToWorker } from "./protocol";

let hand: HandLandmarker | null = null;
let pose: PoseLandmarker | null = null;
let face: FaceLandmarker | null = null;
let objects: ObjectDetector | null = null;
let lastObjectsAt = -Infinity;
/** BM-OBJ-1: objects are found reliably only while they stand still, and Lite2 costs ~50 ms: 2 runs per second. */
const OBJECT_EVERY_MS = 500;
const post = (m: FromWorker) => (self as DedicatedWorkerGlobalScope).postMessage(m);
function closeAll() { hand?.close(); pose?.close(); face?.close(); objects?.close(); hand = null; pose = null; face = null; objects = null; }

async function create(models: ToWorker & { type: "init" }, delegate: Delegate) {
  // Module workers cannot importScripts, so use MediaPipe's ES-module WASM loader (useModule = true).
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe", true);
  // tasks-vision imports its WASM loader with import(), which sets self.ModuleFactory only the first time (the module is
  // cached) and clears it after each task is created. Restore it before every task so three or more tasks can be created.
  const loaderUrl = "/mediapipe/vision_wasm_module_internal.js";
  const loader = (await import(/* @vite-ignore */ loaderUrl)) as { default: unknown };
  const factory = () => { (self as unknown as { ModuleFactory?: unknown }).ModuleFactory = loader.default; };
  const canvas = new OffscreenCanvas(1, 1); // GPU delegate needs a canvas in a worker
  const base = (asset: string) => ({ modelAssetPath: asset, delegate });
  if (models.models.includes("hand")) {
    factory();
    hand = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: base("/models/hand_landmarker.task"), runningMode: "VIDEO", numHands: 2, canvas,
    });
  }
  if (models.models.includes("face")) {
    // Two faces so the quality guard can say "only one face, please" (someone else in view).
    factory();
    face = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: base("/models/face_landmarker.task"), runningMode: "VIDEO", numFaces: 2, outputFaceBlendshapes: true, canvas,
    });
  }
  if (models.models.includes("object")) {
    // EfficientDet-Lite2 int8 (COCO), chosen by BM-OBJ-1 (ADR-0016). Quantised: always on the CPU (XNNPACK).
    factory();
    objects = await ObjectDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "/models/efficientdet_lite2_int8.tflite", delegate: "CPU" }, runningMode: "VIDEO",
      scoreThreshold: 0.2, maxResults: 5, canvas,
    });
    lastObjectsAt = -Infinity;
  }
  if (models.models.includes("pose")) {
    factory();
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
          post({ type: "error", code: "model_load_failed", detail: `${String(err)} | then on CPU: ${String(err2)}` });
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
      if (objects && msg.tMs - lastObjectsAt >= OBJECT_EVERY_MS) {
        lastObjectsAt = msg.tMs;
        const W = msg.bitmap.width, H = msg.bitmap.height;
        frame.objects = objects.detectForVideo(msg.bitmap, msg.tMs).detections.map((d) => {
          const b = d.boundingBox!;
          return { name: d.categories[0]?.categoryName ?? "", score: d.categories[0]?.score ?? 0, box: [b.originX / W, b.originY / H, b.width / W, b.height / H] as [number, number, number, number] };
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
