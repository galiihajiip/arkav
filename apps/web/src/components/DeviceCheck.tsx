/** Camera + microphone check (onboarding step and Settings): small preview, live mic level, record-and-play test. */
import { Camera, Mic, Play, RefreshCw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefs, useT } from "../app/context";
import { permissionFixKey } from "../camera/recovery";
import { useCamera } from "../camera/useCamera";
import { useMic } from "../audio/useMic";
import { Banner, Button, Meter } from "./ui";

export function CameraCheck() {
  const { t } = useT();
  const { prefs, update } = usePrefs();
  const video = useRef<HTMLVideoElement>(null);
  const cam = useCamera(video, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  return (
    <section className="check" aria-labelledby="cam-check">
      <h2 id="cam-check" className="card-title"><Camera aria-hidden="true" className="inline-icon" /> {t("check.camera")}</h2>
      <div className={`check-preview ${cam.status === "live" ? "live" : ""}`}>
        <video ref={video} playsInline muted aria-label={t("check.preview")} />
      </div>
      {cam.status === "live" && <Banner tone="ok" live>{t("check.cameraOk")}</Banner>}
      {cam.status === "error" && (
        <Banner tone="error" title={t(`cam.${cam.error ?? "unknown"}`)}>
          {cam.error === "denied" && <p>{t(permissionFixKey(), { device: t("media.camera") })}</p>}
        </Banner>
      )}
      {cam.devices.length > 1 && (
        <label className="field">
          <span className="field-label">{t("cam.choose")}</span>
          <select className="input" value={cam.deviceId ?? ""} onChange={(e) => cam.switchTo(e.target.value)}>
            {cam.devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
      )}
      <div className="actions">
        {cam.status === "live"
          ? <Button icon={Square} onClick={cam.stop}>{t("check.stopCamera")}</Button>
          : <Button variant="primary" icon={cam.status === "error" ? RefreshCw : Camera} busy={cam.status === "starting"}
              onClick={() => void cam.start()}>{t(cam.status === "error" ? "common.tryAgain" : "check.startCamera")}</Button>}
      </div>
      <p className="muted">{t("check.cameraPrivacy")}</p>
    </section>
  );
}

export function MicCheck() {
  const { t } = useT();
  const mic = useMic();
  const [clip, setClip] = useState<string | null>(null);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip); }, [clip]);
  async function test() {
    if (mic.status === "idle" || mic.status === "error") { if (!(await mic.start())) return; }
    const b = await mic.record(6000);
    if (b && b.size) setClip(URL.createObjectURL(b));
  }
  return (
    <section className="check" aria-labelledby="mic-check">
      <h2 id="mic-check" className="card-title"><Mic aria-hidden="true" className="inline-icon" /> {t("check.mic")}</h2>
      <Meter label={t("check.micLevel")} value={mic.level} valueText={t(mic.speaking ? "check.hearing" : "check.quiet")} />
      <p className="muted" aria-live="polite">
        {mic.status === "recording" ? t("check.recording") : mic.status === "ready" ? t(mic.speaking ? "check.hearing" : "check.speakNow") : t("check.micIntro")}
      </p>
      {mic.status === "error" && (
        <Banner tone="error" title={t(`mic.${mic.error ?? "unknown"}`)}>
          {mic.error === "denied" && <p>{t(permissionFixKey(), { device: t("media.mic") })}</p>}
        </Banner>
      )}
      <div className="actions">
        <Button variant="primary" icon={Mic} busy={mic.status === "recording" || mic.status === "starting"} onClick={() => void test()}>
          {t(mic.status === "recording" ? "check.recording" : "check.recordTest")}
        </Button>
        {mic.status === "recording" && <Button icon={Square} onClick={mic.stopRecording}>{t("check.stopRecording")}</Button>}
      </div>
      {clip && (
        <div className="field">
          <span className="field-label"><Play aria-hidden="true" className="inline-icon" /> {t("check.playback")}</span>
          <audio controls src={clip} />
        </div>
      )}
    </section>
  );
}
