import type { Frame } from "@regain/vision";

const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const ARM_EDGES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24]];

/** Draw landmarks on a canvas that covers the video with the same object-fit: cover mapping. */
export function drawOverlay(c: HTMLCanvasElement, v: HTMLVideoElement, f: Frame | null) {
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const W = (c.width = c.clientWidth * devicePixelRatio);
  const H = (c.height = c.clientHeight * devicePixelRatio);
  ctx.clearRect(0, 0, W, H);
  if (!f || !v.videoWidth) return;
  const s = Math.max(W / v.videoWidth, H / v.videoHeight);
  const ox = (W - v.videoWidth * s) / 2, oy = (H - v.videoHeight * s) / 2;
  const P = (x: number, y: number) => [ox + x * v.videoWidth * s, oy + y * v.videoHeight * s] as const;
  ctx.lineWidth = Math.max(3, 4 * devicePixelRatio);
  ctx.lineCap = "round";
  const edge = (a: readonly [number, number], b: readonly [number, number], color: string) => {
    ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(...P(a[0], a[1])); ctx.lineTo(...P(b[0], b[1])); ctx.stroke();
  };
  if (f.pose) for (const [a, b] of ARM_EDGES) {
    const pa = f.pose[a], pb = f.pose[b];
    if (pa && pb && pa.visibility > 0.5 && pb.visibility > 0.5) edge([pa.x, pa.y], [pb.x, pb.y], "rgba(255,200,0,0.9)");
  }
  for (const h of f.hands) if (h) for (const [a, b] of HAND_EDGES) edge(h[a]!, h[b]!, "rgba(0,230,180,0.95)");
}

/**
 * Face overlay for the mirror view: the eye line, the mouth-corner line and the face midline. When the two lines tilt
 * against each other the asymmetry is visible at a glance (therapist explainability, no numbers on the patient's video).
 */
export function drawFaceOverlay(c: HTMLCanvasElement, v: HTMLVideoElement, face: { points: readonly (readonly [number, number])[] } | null) {
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const W = (c.width = c.clientWidth * devicePixelRatio);
  const H = (c.height = c.clientHeight * devicePixelRatio);
  ctx.clearRect(0, 0, W, H);
  if (!face || !v.videoWidth) return;
  const s = Math.max(W / v.videoWidth, H / v.videoHeight);
  const ox = (W - v.videoWidth * s) / 2, oy = (H - v.videoHeight * s) / 2;
  const P = (i: number) => { const p = face.points[i]!; return [ox + p[0] * v.videoWidth * s, oy + p[1] * v.videoHeight * s] as const; };
  ctx.lineWidth = Math.max(3, 3 * devicePixelRatio);
  ctx.lineCap = "round";
  const line = (a: number, b: number, color: string) => { ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); };
  line(33, 263, "rgba(0,230,180,0.95)");   // eyes (outer corners)
  line(61, 291, "rgba(255,200,0,0.95)");   // mouth corners
  line(10, 152, "rgba(255,255,255,0.6)");  // midline (forehead to chin)
}
