/**
 * Exercise module (container): setup → framing assistant → calibration → live reps → done (+ how did it feel).
 * The finished session is stored on the device and, for a patient who allowed cloud sync, queued for upload.
 */
import {
  calibrateFromSamples, EXERCISES, ExerciseRunner, exerciseById, signal, checkQuality, type Calibration,
  type ExerciseDefinition, type Frame, type Framing, type RunnerState, type Side,
} from "@regain/vision";
import { Hand, Mic, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAuth, usePrefs, useT } from "../app/context";
import { navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { listen, voiceSupported, type Command } from "../audio/voice";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useFraming } from "../camera/framing";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, ChoiceGroup, Page } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { useVision } from "../vision/useVision";
import { buildSyncBody, type RecordedRep } from "./exerciseRecord";
import { drawOverlay } from "./overlay";

type Phase = "setup" | "framing" | "cal_rest" | "cal_target" | "run" | "done";
const CAL_MS = 3000;
const AUTOCAL_MS = 8000; // demo mode watches several repetitions before setting the target

export function ExerciseScreen() {
  const { t, lang } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const route = useRoute();
  const params = route.query;
  const autocal = params.get("autocal") === "1"; // demo/test mode (labelled on screen)
  const defaultSide: Side = (params.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right");
  const [exId, setExId] = useState(params.get("ex") ?? "open_hand");
  const [side, setSide] = useState<Side>(defaultSide);
  const def = (exerciseById(exId) ?? EXERCISES[0]) as ExerciseDefinition;
  const framing: Framing = def.signals.close_up ? "close_up" : "upper_body";
  const models = useMemo(() => (def.needsHand ? (framing === "close_up" ? ["hand"] : ["hand", "pose"]) : ["pose"]) as ("hand" | "pose")[], [def, framing]);
  const L = useCallback((x: { id: string; en: string }) => x[lang], [lang]);

  const [phase, setPhaseState] = useState<Phase>("setup");
  const phaseRef = useRef<Phase>("setup");
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const [state, setState] = useState<RunnerState | null>(null);
  const [calLeft, setCalLeft] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [saved, setSaved] = useState<"queued" | "local_only" | null>(null);
  const [feeling, setFeeling] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samples = useRef<{ rest: number[]; target: number[]; t0: number }>({ rest: [], target: [], t0: 0 });
  const runner = useRef<ExerciseRunner | null>(null);
  const cal = useRef<Calibration | null>(null);
  const rec = useRef<{ startedAt: Date; perf0: number; reps: RecordedRep[]; quality: Record<string, number>; calId: string; sessionId: string } | null>(null);
  const lastSpoken = useRef("");
  const framingAssist = useFraming();

  const say = useCallback((text: string) => { lastSpoken.current = text; tts.speak(text, lang); }, [lang]);
  useEffect(() => { (tts as { enabled: boolean }).enabled = prefs.voice; }, [prefs.voice]);

  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });

  const startCalibration = useCallback(() => {
    samples.current = { rest: [], target: [], t0: 0 };
    setPhase("cal_rest");
    say(autocal ? t("ex.autocal") : t("ex.calRest"));
  }, [autocal, say, t]);

  const onFrame = useCallback((f: Frame) => {
    if (canvasRef.current && videoRef.current) drawOverlay(canvasRef.current, videoRef.current, f);
    const ph = phaseRef.current;
    if (ph === "framing") {
      const q = checkQuality(f, framing, def.needsHand, def.poseLandmarks[side], side);
      if (framingAssist.push(q.ok, q.issue, f.tMs)) startCalibration();
      return;
    }
    const raw = signal(def.signals[framing]!, f, side);
    const s = samples.current;
    if (ph === "cal_rest" || ph === "cal_target") {
      if (!s.t0) s.t0 = f.tMs;
      const left = (autocal ? AUTOCAL_MS : CAL_MS) - (f.tMs - s.t0);
      setCalLeft(Math.max(0, Math.ceil(left / 1000)));
      if (Number.isFinite(raw)) (ph === "cal_rest" ? s.rest : s.target).push(raw);
      if (left <= 0) {
        s.t0 = 0;
        if (ph === "cal_rest" && !autocal) { setPhase("cal_target"); say(t("ex.calTarget")); return; }
        try {
          cal.current = calibrateFromSamples(autocal ? s.rest : [...s.rest, ...s.target], def.direction);
          runner.current = new ExerciseRunner(def, { side, framing, calibration: cal.current });
          rec.current = { startedAt: new Date(), perf0: f.tMs, reps: [], quality: {}, calId: crypto.randomUUID(), sessionId: crypto.randomUUID() };
          setPhase("run");
          say(L(def.cues.start));
        } catch {
          s.rest = []; s.target = [];
          setPhase("cal_rest");
          say(t("ex.calRetry"));
        }
      }
      return;
    }
    if (ph === "run" && runner.current && rec.current) {
      const st = runner.current.push(f);
      const r = rec.current;
      if (!st.quality.ok && st.quality.issue) r.quality[st.quality.issue] = (r.quality[st.quality.issue] ?? 0) + 1;
      const ev = st.event;
      if (ev) {
        const idx = r.reps.length;
        if (ev.type === "aborted") r.reps.push({ idx, outcome: "aborted", startMs: ev.atMs - r.perf0, endMs: ev.atMs - r.perf0, peak: null, score: null });
        else r.reps.push({ idx, outcome: ev.type, startMs: ev.startMs - r.perf0, endMs: ev.endMs - r.perf0, peak: ev.peak,
          score: st.verdict ? st.verdict.pComplete : null, abstained: st.verdict?.kind === "abstain" });
      }
      setState(st);
      if (st.cue) say(L(st.cue));
      if (st.reps >= def.defaultSets.reps) { setPhase("done"); say(t("ex.doneSpeak", { reps: st.reps })); void save(st); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, framing, side, autocal, lang, startCalibration]);

  const vision = useVision(videoRef, models, onFrame);

  async function save(final: RunnerState | null) {
    const r = rec.current;
    if (!r || !cal.current || r.reps.length === 0 || saved) return;
    const endedAt = new Date();
    const reps = final?.reps ?? r.reps.filter((x) => x.outcome === "rep").length;
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    try {
      await addHistory({ id: r.sessionId, startedAt: r.startedAt.toISOString(), endedAt: endedAt.toISOString(), exercise: def.id,
        side, reps, partials: final?.partials ?? 0, target: def.defaultSets.reps, synced: canSync ? "queued" : "local_only" });
      if (canSync && user) {
        await enqueue(user.id, buildSyncBody({ sessionId: r.sessionId, calibrationId: r.calId, def, side, framing,
          startedAt: r.startedAt, endedAt, calibration: cal.current, reps: r.reps, quality: r.quality,
          device: { delegate: vision.stats.delegate, fps: vision.stats.fps, inferMs: vision.stats.inferMs } }), r.sessionId);
      }
      setSaved(canSync ? "queued" : "local_only");
    } catch (e) {
      console.warn("could not store the session on this device", e);
    }
  }

  async function begin() {
    setSaved(null); setFeeling(null); setState(null);
    framingAssist.reset();
    flushSync(() => setPhase("framing")); // the stage must be displayed before it can go fullscreen
    // Requested inside the tap (browsers require a gesture) but not awaited: some browsers never settle the promise.
    void enterFullscreen(stageRef.current);
    say(t(framing === "close_up" ? "ex.framing.close" : "ex.framing.body"));
    await camera.start();
  }
  // Start inference once the camera is live (and again after a camera restart).
  useEffect(() => {
    if (camera.status === "live" && phaseRef.current !== "setup" && vision.status === "idle") {
      const d = params.get("delegate");
      void vision.start({ delegate: d === "CPU" || d === "GPU" ? d : "GPU", poseVariant: params.get("pose") === "lite" ? "lite" : "full" });
    }
  }, [camera.status, vision, params]);

  function finish() {
    if (phaseRef.current === "run") void save(state);
    vision.stop(); camera.stop(); tts.cancel();
    void exitFullscreen();
    if (phaseRef.current === "done" || phaseRef.current === "run") setPhase("done");
    else setPhase("setup");
  }

  // Voice commands during the stage.
  useEffect(() => {
    if (!prefs.voiceCommands || phase === "setup" || !voiceSupported()) return;
    const handle = (cmd: Command) => {
      if (cmd === "stop") finish();
      else if (cmd === "repeat") tts.speak(lastSpoken.current, lang);
      else if (cmd === "help") say(t("voice.helpSpoken"));
      else if (cmd === "start" && phaseRef.current === "framing") startCalibration();
    };
    const l = listen(lang, { onHeard: (txt) => setHeard(txt), onCommand: handle, onError: () => setHeard(null) });
    return () => l.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.voiceCommands, phase === "setup", lang]);

  const progress = Math.max(0, Math.min(1, state?.progress ?? 0));
  const onStage = phase !== "setup" && phase !== "done";

  if (phase === "done") {
    const reps = state?.reps ?? rec.current?.reps.filter((r) => r.outcome === "rep").length ?? 0;
    return (
      <Page title={t("ex.doneTitle")} lead={t("ex.done", { reps })}
        primary={<Button variant="primary" block icon={Play} onClick={() => { setPhase("setup"); }}>{t("ex.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        {saved === "queued" && <Banner tone="ok" live>{t("ex.savedQueued")}</Banner>}
        {saved === "local_only" && <Banner tone="info" live>{t(user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>}
        <ChoiceGroup legend={t("ex.feeling")} value={feeling} columns={1} onChange={(v) => {
          setFeeling(v);
          if (v >= 7) say(t("ex.feelingHigh"));
          if (user?.role === "patient" && consents.cloud_sync) {
            void enqueue(user.id, { symptom_checks: [{ id: crypto.randomUUID(), context: "post_session", pain: v, recorded_at: new Date().toISOString(),
              session_id: rec.current?.sessionId ?? null }] });
          }
        }} options={[
          { value: 0, label: t("ex.feeling.none") }, { value: 3, label: t("ex.feeling.some") }, { value: 7, label: t("ex.feeling.high") },
        ]} />
        {feeling !== null && feeling >= 7 && <Banner tone="warning" title={t("ex.feelingHighTitle")}>{t("ex.feelingHigh")}</Banner>}
      </Page>
    );
  }

  return (
    <>
      {phase === "setup" && (
        <Page title={t("ex.title")} lead={L(def.instruction)}
          primary={<Button variant="primary" block icon={Play} onClick={() => void begin()}>{t("ex.start")}</Button>}
          secondary={<Button block onClick={() => navigate("home")}>{t("common.back")}</Button>}>
          <ChoiceGroup legend={t("ex.choose")} value={exId} onChange={setExId}
            options={EXERCISES.map((e) => ({ value: e.id, label: L(e.title) }))} />
          <ChoiceGroup legend={t("ex.side")} value={side} onChange={(v) => setSide(v)}
            options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
          <Banner tone="warning" title={t("ex.safetyTitle")}>{L(def.safety)}</Banner>
          <Banner tone="info" title={t("ex.setupTitle")}>
            <p><Hand aria-hidden="true" className="inline-icon" /> {t(framing === "close_up" ? "ex.framing.close" : "ex.framing.body")}</p>
            {prefs.voiceCommands && voiceSupported() && <p><Mic aria-hidden="true" className="inline-icon" /> {t("voice.duringExercise")}</p>}
          </Banner>
        </Page>
      )}

      <CameraStage stageRef={stageRef} videoRef={videoRef} canvasRef={canvasRef} camera={camera} hidden={!onStage}
        title={L(def.title)} badge={autocal ? t("ex.demoBadge") : undefined} onExit={finish}
        exitLabel={phase === "run" ? t("ex.stop") : t("common.back")}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}
        hud={<div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-infer={vision.stats.inferMs}
          data-delegate={vision.stats.delegate ?? ""}>{vision.stats.fps} FPS · {vision.stats.inferMs} ms · {vision.stats.delegate}</div>}>
        {vision.status === "starting" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
        {phase === "framing" && vision.status === "running" && (
          <div className="stage-framing" aria-live="polite">
            <div className={`stage-silhouette ${framing}`} aria-hidden="true" />
            <p className="stage-cue">{framingAssist.hint ? t(`quality.${framingAssist.hint}`) : t("ex.framing.hold")}</p>
            <button type="button" className="stage-chip stage-chip-big" onClick={startCalibration}>{t("ex.framing.ready")}</button>
          </div>
        )}
        {(phase === "cal_rest" || phase === "cal_target") && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="stage-big">{autocal ? t("ex.autocal") : t(phase === "cal_rest" ? "ex.calRest" : "ex.calTarget")}</p>
            <p className="stage-huge">{calLeft}</p>
          </div>
        )}
        {phase === "run" && state && (
          <>
            <div className="stage-counter" aria-live="polite" data-testid="rep-count">
              <span className="stage-huge">{state.reps}</span><span>/ {def.defaultSets.reps}</span>
            </div>
            <div className="stage-bottom">
              <div className="stage-progress" role="progressbar" aria-label={t("ex.progress")} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}>
                <div style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="stage-cue" aria-live="polite">
                {state.quality.ok ? (state.cue ? L(state.cue) : "") : t(`quality.${state.quality.issue ?? "no_hand"}`)}
              </p>
            </div>
          </>
        )}
        {heard && <p className="stage-heard" aria-live="polite">{t("voice.heard", { text: heard })}</p>}
      </CameraStage>
    </>
  );
}
