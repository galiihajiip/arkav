/**
 * Landmark replay for the therapist (hand: 21 points; arm: nose, shoulders, elbows, wrists, hips), drawn mirrored like
 * the patient saw it. With `segment` it plays one repetition only (M11 labelling); markers show where each rep was.
 */
import { api, unwrap, type Schemas } from "@regain/api-client";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "../app/context";
import { Button } from "./ui";

const HAND_EDGES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
// Arm layout order: 0 nose, 1 L shoulder, 2 R shoulder, 3 L elbow, 4 R elbow, 5 L wrist, 6 R wrist, 7 L hip, 8 R hip.
const ARM_EDGES: [number, number][] = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8]];

export interface ReplayProps {
  attemptId: string;
  /** Play only this part of the attempt (ms from its start), e.g. one repetition. */
  segment?: { startMs: number; endMs: number };
  /** Repetition spans to mark on the timeline. */
  marks?: { startMs: number; endMs: number; label: string }[];
}

export function Replay({ attemptId, segment, marks }: ReplayProps) {
  const { t } = useT();
  const [trace, setTrace] = useState<Schemas["TraceOut"] | null>(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    api.GET("/api/v1/attempts/{attempt_id}/trace", { params: { path: { attempt_id: attemptId } } }).then(unwrap)
      .then(setTrace).catch(() => setFailed(true));
  }, [attemptId]);
  // Frame range of the segment (a little margin either side so the start and end posture are visible).
  const lo = trace && segment ? Math.max(0, trace.frames.findIndex((f) => f[0]! >= segment.startMs - 300)) : 0;
  const hiRaw = trace && segment ? trace.frames.findIndex((f) => f[0]! > segment.endMs + 300) : -1;
  const hi = trace ? (hiRaw < 0 ? trace.frames.length - 1 : Math.max(lo, hiRaw - 1)) : 0;
  useEffect(() => { setI(lo); }, [lo]);
  useEffect(() => {
    if (!playing || !trace) return;
    const h = setInterval(() => setI((x) => (x + 1 > hi ? (setPlaying(false), x) : x + 1)), 1000 / trace.fps);
    return () => clearInterval(h);
  }, [playing, trace, hi]);
  useEffect(() => {
    const c = canvas.current, fr = trace?.frames[i];
    if (!c || !fr || !trace) return;
    const ctx = c.getContext("2d")!;
    const W = (c.width = c.clientWidth * devicePixelRatio), H = (c.height = c.clientHeight * devicePixelRatio);
    ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H);
    const arm = trace.layout === "arm";
    if (fr.length < 3) return;
    const P = (k: number) => [W - (fr[1 + 2 * k]! / 1000) * W, (fr[2 + 2 * k]! / 1000) * H] as const;
    ctx.strokeStyle = "#6fd1b5"; ctx.lineWidth = 4 * devicePixelRatio; ctx.lineCap = "round";
    for (const [a, b] of arm ? ARM_EDGES : HAND_EDGES) { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }
    if (arm) { ctx.fillStyle = "#6fd1b5"; const [x, y] = P(0); ctx.beginPath(); ctx.arc(x, y, 10 * devicePixelRatio, 0, 2 * Math.PI); ctx.fill(); }
  }, [trace, i]);
  if (failed) return <p className="muted">{t("session.noReplay")}</p>;
  if (!trace) return null;
  const tEnd = trace.frames[trace.frames.length - 1]![0]! || 1;
  return (
    <div className="replay">
      <canvas ref={canvas} className={`replay-canvas${trace.layout === "arm" ? " replay-arm" : ""}`} role="img"
        aria-label={t(trace.layout === "arm" ? "session.replayArm" : "session.replay")} />
      {marks && marks.length > 0 && (
        <div className="replay-marks" aria-hidden="true">
          {marks.map((m, k) => (
            <span key={k} className="replay-mark" style={{ left: `${(m.startMs / tEnd) * 100}%`, width: `${Math.max(1, ((m.endMs - m.startMs) / tEnd) * 100)}%` }}>{m.label}</span>
          ))}
        </div>
      )}
      <div className="actions-inline">
        <Button icon={playing ? Pause : Play} onClick={() => { if (i >= hi) setI(lo); setPlaying(!playing); }}>
          {t(playing ? "session.pause" : "session.play")}
        </Button>
        <label className="replay-slider">
          <span className="sr-only">{t("session.position")}</span>
          <input type="range" min={lo} max={hi} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} />
        </label>
        <span className="muted">{((trace.frames[i]?.[0] ?? 0) / 1000).toFixed(1)} s</span>
      </div>
    </div>
  );
}
