/**
 * Fullscreen camera stage used by every camera module. Owns the visual frame (mirrored video, overlay canvas, top bar,
 * big stop button on the user's strong-hand side) and the problem panel with recovery steps. Modules put their own
 * overlays (counters, cues, targets) in `children`, which render only while the camera is live.
 * Block 15: Emergency stays one tap away on the stage (it covers the app's top bar), and a rest prompt appears after
 * every 15 minutes of camera practice (session time cap).
 */
import { Camera, Phone, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useT } from "../app/context";
import { href } from "../app/router";
import { Button } from "../components/ui";
import { RestPrompt } from "../safety/SafetyUi";
import { demoCameraOn } from "./demoCamera";
import { exitFullscreen } from "./fullscreen";
import { permissionFixKey } from "./recovery";
import type { useCamera } from "./useCamera";

type CameraApi = ReturnType<typeof useCamera>;

export function CameraStage({ stageRef, videoRef, canvasRef, camera, title, badge, hidden, onExit, exitLabel, hud, extraError, children, mirrored = true }: {
  stageRef: RefObject<HTMLDivElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  camera: CameraApi;
  title: string;
  badge?: string;
  hidden?: boolean;
  onExit: () => void;
  exitLabel: string;
  hud?: ReactNode;
  extraError?: string | null; // e.g. model failed to load
  children?: ReactNode;
  mirrored?: boolean;
}) {
  const { t } = useT();
  const { status, error, devices, deviceId } = camera;
  // The top block (badges, Emergency, title) wraps to 1–3 rows depending on the screen. Overlays (counter, heard text, mirror
  // banner) start below it: its measured height is published as --stage-top-h on the stage.
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const top = topRef.current, stage = stageRef.current;
    if (!top || !stage || typeof ResizeObserver === "undefined") return;
    const set = () => stage.style.setProperty("--stage-top-h", `${Math.ceil(top.getBoundingClientRect().bottom - stage.getBoundingClientRect().top)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(top);
    return () => ro.disconnect();
  }, [stageRef]);
  return (
    <div ref={stageRef} className={`stage ${hidden ? "hidden" : ""} ${mirrored ? "mirrored" : ""}`} data-testid="stage"
      role="region" aria-label={title} data-camera={status}>
      <video ref={videoRef} className="stage-video" playsInline muted aria-hidden="true" />
      {canvasRef && <canvas ref={canvasRef} className="stage-overlay" aria-hidden="true" />}
      <div className="stage-top" ref={topRef}>
        {badge && <span className="stage-badge">{badge}</span>}
        {demoCameraOn() && <span className="stage-badge" data-testid="demo-camera-badge">{t("demo.cameraBadge")}</span>}
        <span className="stage-title">{title}</span>
        <a className="stage-chip stage-sos" href={href("emergency")} onClick={() => { camera.stop(); void exitFullscreen(); }} data-testid="stage-emergency">
          <Phone aria-hidden="true" /> {t("stage.emergency")}
        </a>
        {devices.length > 1 && status === "live" && (
          <button type="button" className="stage-chip" onClick={() => {
            const i = devices.findIndex((d) => d.id === deviceId);
            camera.switchTo(devices[(i + 1) % devices.length]!.id);
          }}>
            <Camera aria-hidden="true" /> {t("cam.switch")}
          </button>
        )}
      </div>

      {status === "starting" && <div className="stage-center" role="status">{t("ex.loading")}</div>}
      {status === "paused" && <div className="stage-center" role="status">{t("cam.paused")}</div>}
      {(status === "error" || extraError) && (
        <div className="stage-center stage-problem" role="alert">
          <p className="stage-big">{extraError ?? t(`cam.${error ?? "unknown"}`)}</p>
          {error === "denied" && (
            <div className="stage-steps">
              <p>{t("media.fix.title", { device: t("media.camera") })}</p>
              <p>{t(permissionFixKey(), { device: t("media.camera") })}</p>
            </div>
          )}
          <div className="stage-problem-actions">
            {!extraError && error !== "insecure" && error !== "unsupported" && (
              <Button variant="primary" icon={RefreshCw} onClick={() => void camera.start()}>{t("common.tryAgain")}</Button>
            )}
            {devices.length > 1 && (
              <label className="stage-select">
                <span>{t("cam.choose")}</span>
                <select value={deviceId ?? ""} onChange={(e) => camera.switchTo(e.target.value)}>
                  {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              </label>
            )}
            <Button icon={X} onClick={onExit}>{t("common.back")}</Button>
          </div>
        </div>
      )}

      {status === "live" && !extraError && children}

      <RestPrompt active={!hidden && status === "live"} onFinish={onExit} />
      <button type="button" className="stage-stop" onClick={onExit}>{exitLabel}</button>
      {hud}
    </div>
  );
}
