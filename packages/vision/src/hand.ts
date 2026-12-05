/**
 * Hand geometry from MediaPipe's 21 landmarks (2D, normalised image coordinates).
 * Adapted from neuros-rehab `handMath.ts` (finger curl from joint angles) and hand_ai `handMetrics.ts` (palm-scaled
 * spread/opposition), with owner permission; see CREDITS.md. All measures are scale-free (divided by palm length) and
 * independent of where the hand is in the frame. NaN when the hand is missing.
 *
 * Landmark ids: 0 wrist · 1-4 thumb · 5-8 index · 9-12 middle · 13-16 ring · 17-20 pinky.
 */
import { angleAt, dist, mid, type P2 } from "./geometry";

export const FINGERS = ["thumb", "index", "middle", "ring", "pinky"] as const;
export type Finger = (typeof FINGERS)[number];
export type Five = [number, number, number, number, number];

const CHAINS: number[][] = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]];
/** Total bend (degrees) that counts as a fully curled finger (the thumb bends far less). */
const FULL_BEND = [70, 220, 220, 220, 200];
export const TIPS = [4, 8, 12, 16, 20] as const;

export const palmLength = (h: readonly P2[]): number => dist(h[0]!, h[9]!) + 1e-9;

/** Curl of each finger: 0 = straight, 1 = fully bent. The thumb skips its CMC joint, which barely flexes. */
export function fingerCurls(h: readonly P2[] | null): Five {
  if (!h) return [NaN, NaN, NaN, NaN, NaN];
  return CHAINS.map((chain, f) => {
    let bend = 0;
    for (let i = (f === 0 ? 1 : 0) + 1; i < chain.length - 1; i++) {
      bend += 180 - angleAt(h[chain[i - 1]!]!, h[chain[i]!]!, h[chain[i + 1]!]!);
    }
    return Math.min(1, Math.max(0, bend / FULL_BEND[f]!));
  }) as Five;
}

/** Extension per finger (1 - curl): what "opening" the hand trains. */
export const fingerExtension = (h: readonly P2[] | null): Five => fingerCurls(h).map((c) => 1 - c) as Five;

/** Mean gap between neighbouring fingertips (index–middle–ring–pinky), in palm lengths (finger abduction). */
export function fingerSpread(h: readonly P2[] | null): number {
  if (!h) return NaN;
  const pairs: [number, number][] = [[8, 12], [12, 16], [16, 20]];
  return pairs.reduce((s, [a, b]) => s + dist(h[a]!, h[b]!), 0) / pairs.length / palmLength(h);
}

/** Thumb tip to a fingertip (1 index … 4 pinky), in palm lengths. */
export function thumbGap(h: readonly P2[] | null, finger: 1 | 2 | 3 | 4): number {
  return h ? dist(h[4]!, h[TIPS[finger]]!) / palmLength(h) : NaN;
}

/** Which fingertip the thumb is closest to, and how close (palm lengths). */
export function nearestTouch(h: readonly P2[] | null): { finger: 1 | 2 | 3 | 4 | null; gap: number } {
  if (!h) return { finger: null, gap: NaN };
  let best: { finger: 1 | 2 | 3 | 4; gap: number } = { finger: 1, gap: Infinity };
  for (const f of [1, 2, 3, 4] as const) {
    const g = thumbGap(h, f);
    if (g < best.gap) best = { finger: f, gap: g };
  }
  return best;
}

/** Pinch "closeness": 0 when thumb and index are a palm apart or more, 1 when touching. Higher = more pinched. */
export const pinchCloseness = (h: readonly P2[] | null): number => (h ? Math.max(0, 1 - thumbGap(h, 1)) : NaN);

/** Point between thumb and index tips: the "grabber" used as a cursor in games. */
export const pinchPoint = (h: readonly P2[] | null): P2 | null => (h ? mid(h[4]!, h[8]!) : null);
