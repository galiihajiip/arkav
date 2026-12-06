/**
 * M12 daily activities with real household objects (ADR-0016): cup to the mouth, spoon from a bowl, moving an object.
 * Setup (task, side, safety) → find the object (object detector over a few seconds, or a tap on the screen) → practice
 * with phase cues (reach, grasp, lift, put down) → per-repetition times, straightness and trunk shift → sync.
 * The object detector only locates the object while it stands still; the phases come from hand and body landmarks
 * (packages/vision/src/adl.ts). Frames never leave the device.
 */
import {
  ADL_TASKS, adlFeatures, adlTaskById, AdlTracker, coverRect, gripPoint, locateObject, type AdlPhase, type AdlRep, type AdlState,
  type Detection, type Frame, type P2, type Side,
} from "@regain/vision";
import { Hand, MousePointerClick, Play, Utensils } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PostSessionCheck } from "../safety/SafetyUi";
import { useAuth, usePrefs, useT } from "../app/context";
import { navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, ChoiceGroup, Page, Stat, Toggle } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { SETTLED_RESULTS, useVision } from "../vision/useVision";

const LOCATE_MS = 6000;
const SESSIONS_KEY = "regain.adl.sessions";
/** Early sessions need a companion nearby (confirmed each time); after this many it is a reminder only. */
const EARLY_SESSIONS = 3;

export function AdlScreen() {
  const { t, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const q = useRoute().query;
  const [taskId, setTaskId] = useState(adlTaskById(q.get("task") ?? "")?.id ?? "adl_cup_to_mouth");
  const [side, setSide] = useState<Side>((q.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right"));
  const task = adlTaskById(taskId)!;
  const reps = Math.min(10, Math.max(1, Number(q.get("reps")) || task.defaultReps));
  const [phase, setPhase] = useState<"setup" | "locate" | "run" | "done">("setup");
  const [companion, setCompanion] = useState(false);
  const [seated, setSeated] = useState(false);
  const [found, setFound] = useState<"auto" | "tap" | null>(null);
  const [tapMode, setTapMode] = useState(false);
  const [locLeft, setLocLeft] = useState(0);
  const [live, setLive] = useState<AdlState | null>(null);
  const [done, setDone] = useState<AdlRep[]>([]);
  const [saved, setSaved] = useState<"queued" | "local_only" | null>(null);
  const early = Number(localStorage.getItem(SESSIONS_KEY) ?? 0) < EARLY_SESSIONS;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tracker = useRef<AdlTracker | null>(null);
  const seen = useRef<Detection[][]>([]);
  const locT0 = useRef(0);
  const results = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const lastPhase = useRef<AdlPhase>("rest");
  const lastHand = useRef<P2 | null>(null);
  const startedAt = useRef(new Date());
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);

  const draw = useCallback((st: AdlState | null) => {
    const c = canvasRef.current, v = videoRef.current;
    if (!c || !v || !v.videoWidth) return;
    const W = (c.width = c.clientWidth * devicePixelRatio), H = (c.height = c.clientHeight * devicePixelRatio);
    const g = c.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const r = coverRect(v.videoWidth, v.videoHeight, W, H);
    const P = (p: P2) => [r.dx + p[0] * r.dw, r.dy + p[1] * r.dh] as const;
    const ring = (p: P2, color: string, rad: number) => { g.strokeStyle = color; g.lineWidth = 6 * devicePixelRatio; g.beginPath(); g.arc(...P(p), rad * devicePixelRatio, 0, 2 * Math.PI); g.stroke(); };
    const obj = st?.object ?? tracker.current?.objectAt ?? null;
    if (obj) ring(obj, "rgba(0,230,180,0.95)", 46);
    if (st?.goal) ring(st.goal, "rgba(255,200,0,0.9)", 40);
    if (st?.hand) { g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(...P(st.hand), 10 * devicePixelRatio, 0, 2 * Math.PI); g.fill(); }
  }, []);

  const finishLocate = useCallback((at: P2 | null, how: "auto" | "tap") => {
    if (!tracker.current || !at) return;
    tracker.current.setObject(at);
    setFound(how); setTapMode(false);
    setPhase("run");
    say(t(`adl.go.${task.id}` as never));
  }, [say, t, task.id]);

  const onFrame = useCallback((f: Frame) => {
    if (++results.current < SETTLED_RESULTS) return; // wait for the tracker to settle (GPU/CPU choice)
    const tr = tracker.current;
    if (!tr) return;
    const ph = phaseRef.current;
    if (ph === "locate") {
      if (!locT0.current) locT0.current = f.tMs;
      lastHand.current = gripPoint(f, side) ?? lastHand.current;
      if (f.objects) seen.current.push(f.objects);
      const left = LOCATE_MS - (f.tMs - locT0.current);
      setLocLeft(Math.max(0, Math.ceil(left / 1000)));
      const hit = seen.current.length >= 6 ? locateObject(task, seen.current) : null;
      if (hit) finishLocate(hit.at, "auto");
      else if (left <= 0) setTapMode(true); // not found: ask for a tap instead of failing silently
      draw(null);
      return;
    }
    if (ph !== "run") return;
    const st = tr.push(f);
    if (f.objects) tr.observeObjects(f.objects);
    draw(st);
    if (st.phase !== lastPhase.current) {
      lastPhase.current = st.phase;
      if (st.phase === "grasp") say(t(task.goal === "mouth" ? (task.id === "adl_spoon_scoop" ? "adl.cue.toMouthSpoon" : "adl.cue.toMouth") : "adl.cue.move"));
    }
    setLive((prev) => (prev && prev.phase === st.phase && prev.reps === st.reps ? prev : st));
    if (st.event) {
      say(st.event.success ? t("adl.cue.good") : t("adl.cue.almost"));
      setDone([...tr.results]);
      if (tr.results.length >= reps) void end();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, reps, side, draw, finishLocate, say, t]);
  const vision = useVision(videoRef, ["hand", "pose", "object"], onFrame);
  useEffect(() => {
    if (camera.status === "live" && phase !== "setup" && phase !== "done" && vision.status === "idle") void vision.start({ delegate: "GPU", poseVariant: "lite" }); // three models: the lite pose keeps the frame rate up
  }, [camera.status, phase, vision]);

  async function start() {
    tracker.current = new AdlTracker(task, side);
    seen.current = []; locT0.current = 0; results.current = 0; lastPhase.current = "rest";
    setFound(null); setTapMode(false); setLive(null); setDone([]); setSaved(null);
    startedAt.current = new Date();
    flushSync(() => setPhase("locate"));
    void enterFullscreen(stageRef.current);
    say(t("adl.locateSpoken", { what: t(`adl.obj.${task.id}` as never) }));
    await camera.start();
  }

  function onTap(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!tapMode && phase !== "locate") return;
    const c = e.currentTarget, v = videoRef.current;
    if (!v?.videoWidth) return;
    const rect = c.getBoundingClientRect();
    const r = coverRect(v.videoWidth, v.videoHeight, rect.width, rect.height);
    // The view is mirrored (selfie): the canvas is flipped with CSS, so undo that before mapping to the image.
    const x = rect.width - (e.clientX - rect.left), y = e.clientY - rect.top;
    finishLocate([(x - r.dx) / r.dw, (y - r.dy) / r.dh], "tap");
  }

  async function end() {
    vision.stop(); camera.stop(); tts.cancel();
    void exitFullscreen();
    const res = tracker.current?.results ?? [];
    setDone([...res]);
    setPhase("done");
    localStorage.setItem(SESSIONS_KEY, String(Number(localStorage.getItem(SESSIONS_KEY) ?? 0) + 1));
    if (!res.length) return;
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const endedAt = new Date(), sessionId = crypto.randomUUID(), t0 = startedAt.current;
    await addHistory({ id: sessionId, startedAt: t0.toISOString(), endedAt: endedAt.toISOString(), exercise: task.id, side,
      reps: res.filter((r) => r.success).length, partials: res.filter((r) => !r.success).length, target: reps, synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
    if (canSync && user) {
      const base = res[0]!.startMs;
      const ok = res.filter((r) => r.success);
      const mean = (k: keyof AdlRep) => (ok.length ? Math.round(ok.reduce((s, r) => s + Number(r[k]), 0) / ok.length) : undefined);
      await enqueue(user.id, { sessions: [{ id: sessionId, started_at: t0.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
        device: { delegate: vision.stats.delegate, fps: vision.stats.fps, infer_ms: vision.stats.inferMs, app_version: "web" },
        model_versions: { tasks_vision: "1.3.0", exercise: `${task.id}@${task.version}`, object_detector: "efficientdet_lite2_int8" },
        attempts: [{
          id: crypto.randomUUID(), exercise_slug: task.id, exercise_version: task.version, side, framing: "upper_body",
          started_at: t0.toISOString(), ended_at: endedAt.toISOString(),
          reps_completed: ok.length, reps_partial: res.length - ok.length, reps_aborted: 0,
          summary: Object.fromEntries(Object.entries({ object_found: found === "tap" ? "tap" : "auto", total_ms_mean: mean("totalMs"),
            transport_ms_mean: mean("transportMs"), companion: companion ? 1 : 0 }).filter(([, v]) => v !== undefined)) as Record<string, number | string>,
          reps: res.map((r) => ({ id: crypto.randomUUID(), idx: r.idx, outcome: r.success ? "rep" as const : "partial" as const,
            started_ms: Math.max(0, Math.round(r.startMs - base)), ended_ms: Math.max(0, Math.round(r.endMs - base)), features: adlFeatures(r) })),
        }] }] }, sessionId).catch(() => undefined);
    }
    setSaved(canSync ? "queued" : "local_only");
  }

  if (phase === "setup") {
    const canStart = seated && (companion || !early);
    return (
      <Page title={t("adl.title")} lead={t("adl.lead")}
        primary={<Button variant="primary" block icon={Play} disabled={!canStart} onClick={() => void start()}>{t("adl.start")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("common.back")}</Button>}>
        <ChoiceGroup legend={t("adl.chooseTask")} value={taskId} onChange={setTaskId}
          options={ADL_TASKS.map((x) => ({ value: x.id, label: x.title[lang], description: x.instruction[lang] }))} />
        <ChoiceGroup legend={t("ex.side")} hint={t("ex.sideHint")} value={side} onChange={setSide}
          options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
        <Card title={t("adl.prepare")} tone="soft">
          <p><Utensils aria-hidden="true" className="inline-icon" /> {task.setup[lang]}</p>
          <p className="muted">{t("adl.camera")}</p>
        </Card>
        <Banner tone="warning" title={t("ex.safetyTitle")}>
          <p>{task.safety[lang]}</p>
          <Toggle label={t("adl.seated")} checked={seated} onChange={setSeated} />
          <Toggle label={t("adl.companion")} description={early ? t("adl.companionEarly", { n: EARLY_SESSIONS }) : t("adl.companionLater")} checked={companion} onChange={setCompanion} />
        </Banner>
        <p className="muted">{t("adl.note")}</p>
      </Page>
    );
  }

  if (phase === "done") {
    const ok = done.filter((r) => r.success);
    const avg = (k: "totalMs" | "transportMs") => (ok.length ? ok.reduce((s, r) => s + r[k], 0) / ok.length : NaN);
    return (
      <Page title={t("adl.doneTitle")} lead={t("adl.done", { ok: ok.length, n: done.length })}
        primary={<Button variant="primary" block icon={Play} onClick={() => setPhase("setup")}>{t("ex.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        {saved === "queued" && <Banner tone="ok" live>{t("ex.savedQueued")}</Banner>}
        {saved === "local_only" && <Banner tone="info" live>{t(user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>}
        {done.length === 0 && <Banner tone="info">{t("adl.none")}</Banner>}
        <PostSessionCheck sessionId={null} />
        {done.length > 0 && (
          <Card title={t("sum.title")}>
            <div className="stats" data-testid="adl-summary" data-reps={done.length} data-ok={ok.length}>
              <Stat label={t("adl.stat.done")} value={`${ok.length} / ${done.length}`} />
              {Number.isFinite(avg("totalMs")) && <Stat label={t("adl.stat.time")} value={t("sum.seconds", { s: fmt.number(avg("totalMs") / 1000, 1) })} />}
              {Number.isFinite(avg("transportMs")) && <Stat label={t("adl.stat.transport")} value={t("sum.seconds", { s: fmt.number(avg("transportMs") / 1000, 1) })} />}
            </div>
            <p className="muted">{t("adl.objFound", { how: t(found === "tap" ? "adl.byTap" : "adl.byCamera") })}</p>
            <p className="muted">{t("sum.note")}</p>
          </Card>
        )}
      </Page>
    );
  }

  const ph = live?.phase ?? "rest";
  return (
    <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} title={task.title[lang]} onExit={() => void end()}
      exitLabel={t("ex.stop")} extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}
      hud={<div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-infer={vision.stats.inferMs}
        data-delegate={vision.stats.delegate ?? ""}>{vision.stats.fps} FPS · {vision.stats.inferMs} ms · {vision.stats.delegate}</div>}>
      <canvas ref={canvasRef} className="stage-overlay adl-canvas" data-testid="adl-canvas" onClick={onTap} aria-hidden="true" />
      {vision.status !== "running" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
      {phase === "locate" && vision.status === "running" && (
        <div className="stage-center" aria-live="polite" data-testid="adl-locate">
          <p className="stage-big">{tapMode ? t("adl.tapPrompt", { what: t(`adl.obj.${task.id}` as never) }) : t("adl.locating", { what: t(`adl.obj.${task.id}` as never) })}</p>
          {!tapMode && <p className="stage-huge">{locLeft}</p>}
          {!tapMode && <button type="button" className="stage-chip stage-chip-big" onClick={() => setTapMode(true)}><MousePointerClick aria-hidden="true" /> {t("adl.tapInstead")}</button>}
          {tapMode && (
            // Keyboard / one-tap alternative to tapping the picture: the hand resting on the object marks it.
            <button type="button" className="stage-chip stage-chip-big" disabled={!lastHand.current} onClick={() => finishLocate(lastHand.current, "tap")}>
              <Hand aria-hidden="true" /> {t("adl.useHand", { what: t(`adl.obj.${task.id}` as never) })}
            </button>
          )}
        </div>
      )}
      {phase === "run" && (
        <>
          <div className="stage-counter" aria-live="polite" data-testid="adl-count" data-reps={done.length}>
            <span className="stage-huge">{done.length}</span><span>/ {reps}</span>
          </div>
          <div className="stage-bottom">
            <p className="stage-cue adl-phase" aria-live="polite" data-testid="adl-phase" data-phase={ph}>
              <Hand aria-hidden="true" className="inline-icon" /> {t(`adl.phase.${ph}` as never)}
            </p>
            <p className="muted adl-found">{t("adl.objFound", { how: t(found === "tap" ? "adl.byTap" : "adl.byCamera") })}</p>
          </div>
        </>
      )}
    </CameraStage>
  );
}
