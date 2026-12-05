/**
 * Big, simple hand picture: each finger fills up as it opens (or as it is reached, for thumb opposition).
 * The patient sees a picture, never raw numbers (numbers go to the therapist view). Colour is not the only signal:
 * filled fingers also get a ✓ when they reach the goal, and every finger has a text label for screen readers.
 */
import type { Five } from "@regain/vision";

const NAMES_ID = ["Ibu jari", "Telunjuk", "Jari tengah", "Jari manis", "Kelingking"];
const NAMES_EN = ["Thumb", "Index", "Middle", "Ring", "Little finger"];
// Finger rectangles (x, y, w, h) in a 200×220 viewBox; thumb angled at the side.
const FINGERS = [
  { x: 18, y: 120, w: 30, h: 70, rot: -38 },
  { x: 52, y: 20, w: 30, h: 100 },
  { x: 86, y: 8, w: 30, h: 112 },
  { x: 120, y: 18, w: 30, h: 102 },
  { x: 154, y: 42, w: 28, h: 80 },
];

export function HandDiagram({ fill, goal = 0.9, mirrored, lang, label, onStage, highlight }: {
  fill: Five; goal?: number; mirrored?: boolean; lang: "id" | "en"; label: string; onStage?: boolean; highlight?: number | null;
}) {
  const names = lang === "id" ? NAMES_ID : NAMES_EN;
  const desc = fill.map((v, i) => `${names[i]}: ${Number.isFinite(v) ? `${Math.round(v * 100)}%` : "—"}`).join(", ");
  return (
    <figure className={`hand-diagram ${onStage ? "on-stage" : ""}`}>
      <svg viewBox="-36 0 236 220" role="img" aria-label={`${label}. ${desc}`} style={mirrored ? { transform: "scaleX(-1)" } : undefined}>
        <rect x="40" y="118" width="148" height="92" rx="34" className="hd-palm" />
        {FINGERS.map((f, i) => {
          const v = Number.isFinite(fill[i]!) ? Math.max(0, Math.min(1, fill[i]!)) : 0;
          const done = v >= goal;
          const tf = f.rot ? `rotate(${f.rot} ${f.x + f.w / 2} ${f.y + f.h})` : undefined;
          return (
            <g key={i} transform={tf} className={`hd-finger ${done ? "done" : ""} ${highlight === i ? "target" : ""}`}>
              <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={f.w / 2} className="hd-track" />
              <rect x={f.x} y={f.y + f.h * (1 - v)} width={f.w} height={f.h * v} rx={f.w / 2} className="hd-fill" />
              {done && <text x={f.x + f.w / 2} y={f.y + 24} textAnchor="middle" className="hd-check" aria-hidden="true">✓</text>}
            </g>
          );
        })}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
