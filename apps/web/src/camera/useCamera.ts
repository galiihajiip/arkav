/**
 * Camera lifecycle for exercise screens: permission, device choice (remembered), live preview, and every failure an
 * elderly user can hit, mapped to a plain recovery message: denied, no camera, in use by another app, unplugged or
 * permission revoked mid-session, insecure page, unsupported browser. Pauses when the app is hidden (incoming call,
 * app switch) and resumes or restarts the camera when it comes back. Keeps the screen awake while live.
 */
import { demoCameraOn, demoStream } from "./demoCamera";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type CameraError = "denied" | "no_camera" | "busy" | "ended" | "insecure" | "unsupported" | "unknown";
export type CameraStatus = "idle" | "starting" | "live" | "paused" | "error";
export interface CameraDevice { id: string; label: string }

export function mapCameraError(e: unknown): CameraError {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "no_camera";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  if (name === "NotSupportedError" || name === "TypeError") return "unsupported";
  return "unknown";
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>, opts: { preferredId?: string | null; onDeviceChosen?: (id: string) => void } = {}) {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(opts.preferredId ?? null);
  const stream = useRef<MediaStream | null>(null);
  const demoStop = useRef<(() => void) | null>(null);
  const wanted = useRef(false); // the user wants the camera on (survives hide/show)
  const statusRef = useRef(status);
  statusRef.current = status;
  const onChosen = useRef(opts.onDeviceChosen);
  onChosen.current = opts.onDeviceChosen;

  const listDevices = useCallback(async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === "videoinput").map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
      setDevices(cams);
      return cams;
    } catch { return []; }
  }, []);

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    stream.current = null;
    demoStop.current?.(); demoStop.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [videoRef]);

  const fail = useCallback((e: CameraError) => { release(); setError(e); setStatus("error"); }, [release]);

  const start = useCallback(async (id: string | null = deviceId) => {
    wanted.current = true;
    setError(null);
    if (!window.isSecureContext) return fail("insecure");
    setStatus("starting");
    release();
    if (demoCameraOn()) {
      // Demo camera: an example clip instead of the webcam (pitch fallback; see demoCamera.ts).
      try {
        const d = await demoStream();
        stream.current = d.stream; demoStop.current = d.stop;
        const v = videoRef.current;
        if (v) { v.srcObject = d.stream; v.muted = true; v.playsInline = true; await v.play().catch(() => undefined); }
        setStatus("live");
      } catch { fail("no_camera"); }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) return fail("unsupported");
    const video: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    try {
      let s: MediaStream;
      try {
        s = await navigator.mediaDevices.getUserMedia({ video: id ? { ...video, deviceId: { exact: id } } : { ...video, facingMode: "user" }, audio: false });
      } catch (e) {
        if (!id || (e as { name?: string }).name !== "OverconstrainedError") throw e;
        s = await navigator.mediaDevices.getUserMedia({ video: { ...video, facingMode: "user" }, audio: false }); // remembered camera gone
      }
      stream.current = s;
      const track = s.getVideoTracks()[0];
      if (track) track.onended = () => { if (wanted.current) fail("ended"); }; // unplugged, revoked, taken by the OS
      const actual = track?.getSettings().deviceId ?? null;
      setDeviceId(actual);
      if (actual) onChosen.current?.(actual);
      const v = videoRef.current;
      if (v) {
        v.srcObject = s; v.muted = true; v.playsInline = true;
        await v.play().catch(() => undefined); // autoplay can be refused before a gesture; the stage has one
      }
      setStatus("live");
      void listDevices();
    } catch (e) {
      fail(mapCameraError(e));
    }
  }, [deviceId, fail, listDevices, release, videoRef]);

  const stop = useCallback(() => { wanted.current = false; release(); setStatus("idle"); setError(null); }, [release]);

  const switchTo = useCallback((id: string) => { setDeviceId(id); void start(id); }, [start]);

  // Hidden (call, app switch): pause the track; on return resume, or restart if the OS took the camera away (iOS).
  useEffect(() => {
    const onVis = () => {
      const t = stream.current?.getVideoTracks()[0];
      if (document.hidden) {
        if (t && statusRef.current === "live") { t.enabled = false; setStatus("paused"); }
      } else if (wanted.current && statusRef.current === "paused") {
        if (!t || t.readyState === "ended") void start();
        else { t.enabled = true; void videoRef.current?.play().catch(() => undefined); setStatus("live"); }
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [start, videoRef]);

  // A camera plugged in or out: refresh the list; if ours disappeared, say so.
  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const on = async () => {
      const cams = await listDevices();
      const t = stream.current?.getVideoTracks()[0];
      if (wanted.current && t && !cams.some((c) => c.id === t.getSettings().deviceId) && cams.length > 0) fail("ended");
    };
    md.addEventListener("devicechange", on);
    return () => md.removeEventListener("devicechange", on);
  }, [fail, listDevices]);

  // Permission revoked from the browser UI while live.
  useEffect(() => {
    let perm: PermissionStatus | null = null;
    navigator.permissions?.query({ name: "camera" as PermissionName }).then((p) => {
      perm = p;
      p.onchange = () => { if (p.state === "denied" && wanted.current) fail("denied"); };
    }).catch(() => undefined);
    return () => { if (perm) perm.onchange = null; };
  }, [fail]);

  // Keep the screen on while the camera is live; re-acquire after the page becomes visible again.
  useEffect(() => {
    if (status !== "live" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    navigator.wakeLock.request("screen").then((l) => { if (cancelled) void l.release(); else lock = l; }).catch(() => undefined);
    return () => { cancelled = true; void lock?.release().catch(() => undefined); };
  }, [status]);

  useEffect(() => () => { wanted.current = false; release(); }, [release]);

  return { status, error, devices, deviceId, start, stop, switchTo, listDevices };
}
