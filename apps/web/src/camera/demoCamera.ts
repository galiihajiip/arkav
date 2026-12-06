/**
 * Demo camera (Block 17): a looping example clip used as the camera, for the pitch and the video when the venue's
 * camera, light or Wi-Fi fails. Deterministic and offline (clips are local files). The clip is drawn on a canvas and
 * the canvas is captured, which works in Chrome, Edge, Firefox and Safari (video.captureStream does not in Safari).
 * The rest of the pipeline (worker, landmarks, counting) is the real one. A "Demo" badge stays on the stage.
 */
const KEY = "regain.demoCamera";

export function demoCameraOn(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function setDemoCamera(on: boolean) {
  try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}

/** Which clip fits the screen being shown (hash route + query). */
export function demoClipFor(hash: string = location.hash): string[] {
  const [path = "", qs = ""] = hash.replace(/^#/, "").split("?");
  const q = new URLSearchParams(qs);
  const ex = q.get("ex") ?? "";
  const arm = ["extend_elbow", "flex_elbow", "shoulder_abduction", "shoulder_flexion", "reach_forward", "reach_side", "hand_to_mouth", "lift_object"];
  if (path.startsWith("/latihan")) return arm.includes(ex) ? ["/exemplars/extend_elbow.mp4", "/aot/aot_elbow_flex_right.mp4"] : [`/exemplars/${ex || "open_hand"}.mp4`, "/exemplars/open_hand.mp4"];
  if (path.startsWith("/permainan")) return ["pop", "balloon"].includes(q.get("g") ?? "") ? ["/exemplars/extend_elbow.mp4", "/aot/aot_reach_high_right.mp4"] : ["/exemplars/open_hand.mp4"];
  return ["/aot/aot_reach_high_right.mp4"]; // mirror, watch-imagine-do, daily activities, self-check: the seated avatar
}

async function loadFirst(srcs: string[]): Promise<HTMLVideoElement> {
  for (const src of srcs) {
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.src = src;
    const ok = await new Promise<boolean>((res) => {
      v.onloadeddata = () => res(true);
      v.onerror = () => res(false);
    });
    if (ok) { await v.play().catch(() => undefined); return v; }
  }
  throw new DOMException("no demo clip", "NotFoundError");
}

/** A MediaStream that plays the clip like a webcam; stop() ends the loop and the video. */
export async function demoStream(srcs: string[] = demoClipFor()): Promise<{ stream: MediaStream; stop: () => void }> {
  const v = await loadFirst(srcs);
  const c = document.createElement("canvas");
  c.width = v.videoWidth || 640; c.height = v.videoHeight || 360;
  const g = c.getContext("2d")!;
  let raf = 0, alive = true;
  const draw = () => { if (!alive) return; g.drawImage(v, 0, 0, c.width, c.height); raf = requestAnimationFrame(draw); };
  draw();
  const stream = c.captureStream(24);
  return {
    stream,
    stop: () => { alive = false; cancelAnimationFrame(raf); v.pause(); v.removeAttribute("src"); v.load(); stream.getTracks().forEach((t) => t.stop()); },
  };
}
