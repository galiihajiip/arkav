/** Per-frame scalar signals that drive live exercises. NaN = not measurable in this frame (never guessed). */
import { angleAt, dist, mid, NAN2, type P2 } from "./geometry";
import { fingerSpread, nearestTouch, pinchCloseness } from "./hand";
import { HAND, POSE, type Frame } from "./types";

export type Side = "left" | "right";
export type SignalName = "hand_openness" | "elbow_angle" | "wrist_extension" | "hand_height" | "wrist_rise"
  | "finger_spread" | "pinch" | "thumb_touch" | "arm_elevation" | "hand_mouth" | "reach_side" | "hip_rise" | "hand_size";

const VIS = 0.5;
const posePt = (f: Frame, i: number): P2 => {
  const p = f.pose?.[i];
  return p && p.visibility >= VIS ? [p.x, p.y] : NAN2;
};

/** Pick the hand matching the user's affected side when handedness is known, else the first detected hand. */
export function pickHand(f: Frame, side: Side): readonly P2[] | null {
  // MediaPipe labels handedness from the (unmirrored) image; REGAIN feeds unmirrored frames and mirrors only the display.
  const want = side === "left" ? "Left" : "Right";
  if (f.handedness) {
    const i = f.handedness.findIndex((h) => h === want);
    if (i >= 0 && f.hands[i as 0 | 1]) return f.hands[i as 0 | 1];
  }
  return f.hands[0] ?? f.hands[1] ?? null;
}

const idx = (side: Side) => side === "left"
  ? { sh: POSE.L_SHOULDER, el: POSE.L_ELBOW, wr: POSE.L_WRIST, hip: POSE.L_HIP, osh: POSE.R_SHOULDER }
  : { sh: POSE.R_SHOULDER, el: POSE.R_ELBOW, wr: POSE.R_WRIST, hip: POSE.R_HIP, osh: POSE.L_SHOULDER };

export function signal(name: SignalName, f: Frame, side: Side): number {
  const j = idx(side);
  const h = pickHand(f, side);
  switch (name) {
    case "hand_openness": {
      if (!h) return NaN;
      const palm = dist(h[HAND.MIDDLE_MCP]!, h[HAND.WRIST]!) + 1e-9;
      const tips = [HAND.INDEX_TIP, HAND.MIDDLE_TIP, HAND.RING_TIP, HAND.PINKY_TIP];
      return tips.reduce((s, t) => s + dist(h[t]!, h[HAND.WRIST]!), 0) / tips.length / palm;
    }
    case "elbow_angle":
      return angleAt(posePt(f, j.sh), posePt(f, j.el), posePt(f, j.wr));
    case "wrist_extension": {
      // Upper-body mode: forearm (pose elbow→wrist) vs hand (wrist→middle MCP).
      const el = posePt(f, j.el);
      if (h && Number.isFinite(el[0])) return angleAt(el, h[HAND.WRIST]!, h[HAND.MIDDLE_MCP]!);
      // Close-up mode: hand pitch relative to the image horizontal (forearm assumed resting on the table).
      if (!h) return NaN;
      const v = [h[HAND.MIDDLE_MCP]![0] - h[HAND.WRIST]![0], h[HAND.WRIST]![1] - h[HAND.MIDDLE_MCP]![1]];
      return (Math.atan2(v[1]!, Math.abs(v[0]!)) * 180) / Math.PI;
    }
    case "hand_height":
      // Close-up mode: 0 = bottom of the frame, 1 = top.
      return h ? 1 - h[HAND.WRIST]![1] : NaN;
    case "finger_spread":
      return fingerSpread(h);
    case "pinch":
      // Thumb–index closeness (finger tapping, pinch & hold): 0 a palm apart, 1 touching.
      return pinchCloseness(h);
    case "thumb_touch": {
      // Thumb opposition: closeness of the thumb to whichever fingertip it is nearest.
      const n = nearestTouch(h);
      return Number.isFinite(n.gap) ? Math.max(0, 1 - n.gap) : NaN;
    }
    case "hand_size":
      // Close-up reach/elbow extension toward a front camera: the hand looks bigger as it comes closer. ln(palm length)
      // so the change is relative. On the exercise videos this separates complete from incomplete elbow extension
      // (per-clip AUC 0.79 one-sided, 0.93 for any size change), where hand height does not (Block 09 golden test).
      return h ? Math.log(dist(h[HAND.WRIST]!, h[HAND.MIDDLE_MCP]!) + 1e-9) : NaN;
    case "arm_elevation":
      // Angle at the shoulder between the trunk (shoulder→hip) and the upper arm (shoulder→elbow): 0° arm down,
      // 90° horizontal, 180° overhead. Abduction is fully visible from the front; flexion (forward) is best from the side.
      return angleAt(posePt(f, j.hip), posePt(f, j.sh), posePt(f, j.el));
    case "hand_mouth": {
      // Drinking-task proxy: closeness of the wrist to the mouth, in shoulder widths (1 = touching).
      const sw = dist(posePt(f, j.sh), posePt(f, j.osh));
      const mouth = mid(posePt(f, 9), posePt(f, 10));
      return Number.isFinite(sw) && sw > 1e-3 ? 1 - dist(posePt(f, j.wr), mouth) / sw : NaN;
    }
    case "reach_side": {
      // Sideways reach: wrist distance outward from the shoulder, in shoulder widths (image x; sign per side).
      const sh = posePt(f, j.sh), wr = posePt(f, j.wr), osh = posePt(f, j.osh);
      const sw = dist(sh, osh);
      const out = Math.sign(sh[0] - osh[0]); // away from the body midline
      return Number.isFinite(sw) && sw > 1e-3 ? (out * (wr[0] - sh[0])) / sw : NaN;
    }
    case "hip_rise": {
      // Sit-to-stand: hip midpoint height relative to the shoulder width (larger when standing up).
      const hm = mid(posePt(f, POSE.L_HIP), posePt(f, POSE.R_HIP));
      const sw = dist(posePt(f, POSE.L_SHOULDER), posePt(f, POSE.R_SHOULDER));
      return Number.isFinite(sw) && sw > 1e-3 ? -hm[1] / sw : NaN;
    }
    case "wrist_rise": {
      const sh = posePt(f, j.sh), wr = posePt(f, j.wr), osh = posePt(f, j.osh);
      const sw = dist(sh, osh);
      return Number.isFinite(sw) && sw > 1e-3 ? (sh[1] - wr[1]) / sw : NaN;
    }
  }
}
