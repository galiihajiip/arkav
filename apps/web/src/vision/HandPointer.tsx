/**
 * Point-to-select with the hand (camera), so a screen game doubles as arm and hand practice. The index fingertip moves a
 * large cursor over the page; holding it over a button for DWELL_MS presses it (a ring fills while waiting). The central
 * part of the camera view maps to the whole screen, so small reaches cover it. Uses the same on-device hand tracker as
 * the hand module; frames never leave the device. Touch keeps working at the same time.
 */
import { HAND, OneEuro, type Frame } from "@regain/vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefs, useT } from "../app/context";
import { useCamera } from "../camera/useCamera";
import { useVision } from "./useVision";

export const DWELL_MS = 1200;
const REACH = [0.15, 0.85] as const; // part of the camera view that maps to the full screen

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function HandPointer({ onStatus }: { onStatus?: (s: "starting" | "live" | "error", message?: string) => void }) {
  const { t } = useT();
  const { prefs } = usePrefs();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId });
  const [pos, setPos] = useState<{ x: number; y: number; seen: boolean }>({ x: 0.5, y: 0.5, seen: false });
  const [dwell, setDwell] = useState(0);
  const fx = useRef(new OneEuro(1.0, 0.02)), fy = useRef(new OneEuro(1.0, 0.02));
  const target = useRef<{ el: Element | null; since: number }>({ el: null, since: 0 });

  const onFrame = useCallback((f: Frame) => {
    const h = f.hands[0] ?? f.hands[1];
    if (!h) { setPos((p) => ({ ...p, seen: false })); target.current = { el: null, since: 0 }; setDwell(0); return; }
    const tip = h[HAND.INDEX_TIP]!;
    const map = (v: number) => clamp01((v - REACH[0]) / (REACH[1] - REACH[0]));
    const x = fx.current.filter(map(1 - tip[0]), f.tMs), y = fy.current.filter(map(tip[1]), f.tMs);
    setPos({ x, y, seen: true });
    const el = document.elementFromPoint(x * innerWidth, y * innerHeight)?.closest("button:not([disabled]), [data-pointable]") ?? null;
    const now = performance.now();
    if (el !== target.current.el) { target.current = { el, since: now }; setDwell(0); return; }
    if (!el) return;
    const p = (now - target.current.since) / DWELL_MS;
    if (p >= 1) {
      (el as HTMLElement).click();
      target.current = { el, since: now + 800 }; // short pause before the same button can fire again
      setDwell(0);
    } else setDwell(Math.max(0, p));
  }, []);

  const vision = useVision(videoRef, ["hand"], onFrame);
  useEffect(() => { void camera.start(); return () => { vision.stop(); camera.stop(); }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { if (camera.status === "live" && vision.status === "idle") void vision.start({ delegate: "GPU" }); }, [camera.status, vision]);
  useEffect(() => {
    if (camera.status === "error" || vision.status === "error") onStatus?.("error", camera.error ? t(`cam.${camera.error}`) : t("cam.model_load_failed"));
    else if (vision.status === "running") onStatus?.("live");
    else onStatus?.("starting");
  }, [camera.status, camera.error, vision.status, onStatus, t]);

  return (
    <>
      <div className="pointer-cam" aria-hidden="true">
        <video ref={videoRef} playsInline muted />
        <span>{vision.status === "running" ? (pos.seen ? t("cog.pointer.seen") : t("cog.pointer.show")) : t("ex.loading")}</span>
      </div>
      {pos.seen && (
        <div className="pointer-cursor" data-testid="pointer-cursor" aria-hidden="true"
          style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, ["--dwell" as string]: dwell }} />
      )}
    </>
  );
}
