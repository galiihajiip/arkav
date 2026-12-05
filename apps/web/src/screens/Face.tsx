/**
 * Face module (M3): (1) a guided facial check compared with the person's OWN earlier checks (never a population
 * "stroke score", never "normal"); a large sudden change routes to BE-FAST / call 119. (2) Face exercises in a mirror
 * view with a symmetry meter (target = the healthier side). Face images never leave the device: only numbers are kept,
 * and synced only with the cloud_sync consent.
 */
import {
  calibrateFromSamples, compareToBaseline, EXPRESSIONS, FACE_MOVES, FaceExerciseRunner, faceFeatures, faceQuality,
  summariseCapture, type Capture, type ChangeResult, type Expression, type FaceBaseline, type FaceFeatures, type FaceIssue,
  type FaceObs, type FaceRepState, type Frame,
} from "@regain/vision";
import { AlertTriangle, Phone, Play, ScanFace, Smile } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAuth, usePrefs, useT } from "../app/context";
import { href, navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { useImageStats } from "../camera/useImageStats";
import { Banner, Button, Card, ChoiceGroup, LinkButton, Meter, Page, Stat } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { useVision } from "../vision/useVision";
import { drawFaceOverlay } from "./overlay";

const BASELINE_KEY = "regain.face.baseline";
const STABLE_MS = 800, CAPTURE_FRAMES = 12, EXPRESSION_TIMEOUT_MS = 7000;
/** Blendshape cue that the requested expression is being made (the capture waits for it, up to a timeout). */
const EXPRESSION_CUE: Partial<Record<Expression, (b: Record<string, number>) => boolean>> = {
  brows: (b) => (b.browInnerUp ?? 0) > 0.3,
  eyes: (b) => ((b.eyeBlinkLeft ?? 0) + (b.eyeBlinkRight ?? 0)) / 2 > 0.5,
  smile: (b) => ((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2 > 0.3,
  cheeks: (b) => (b.cheekPuff ?? 0) > 0.2,
  pucker: (b) => (b.mouthPucker ?? 0) > 0.3,
};

type Mode = "menu" | "check" | "check_result" | "exercise_setup" | "exercise" | "exercise_done";

export function loadFaceBaseline(): FaceBaseline {
  try { return JSON.parse(localStorage.getItem(BASELINE_KEY) ?? "{}") as FaceBaseline; } catch { return {}; }
}

/** Test hook: E2E tests inject recorded landmark numbers (no images) to drive the flow without a real face. */
const replayFrames = (): FaceObs[] | null => (window as unknown as { __REGAIN_FACE_REPLAY__?: FaceObs[] }).__REGAIN_FACE_REPLAY__ ?? null;

export function FaceScreen() {
  const { t, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const q = useRoute().query;
  const [mode, setModeState] = useState<Mode>(q.get("mode") === "exercise" ? "exercise_setup" : "menu");
  const modeRef = useRef<Mode>(mode);
  const setMode = (m: Mode) => { modeRef.current = m; setModeState(m); };
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const stats = useImageStats(videoRef, mode === "check" || mode === "exercise");
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  useEffect(() => { (tts as { enabled: boolean }).enabled = prefs.voice; }, [prefs.voice]);
  const replay = useRef<{ frames: FaceObs[]; i: number } | null>(null);

  // ---- guided check state
  const [exIdx, setExIdx] = useState(0);
  const [hint, setHint] = useState<FaceIssue | null>(null);
  const [capturing, setCapturing] = useState(0);
  const [result, setResult] = useState<ChangeResult | null>(null);
  const check = useRef<{ idx: number; okSince: number; startedAt: number; frames: FaceFeatures[]; captures: Partial<Record<Expression, Capture>>; unclear: Expression[] }>(
    { idx: 0, okSince: NaN, startedAt: NaN, frames: [], captures: {}, unclear: [] });

  // ---- exercise state
  const affectedDefault = patient?.profile.affected_side === "left" ? "left" : patient?.profile.affected_side === "right" ? "right" : null;
  const [moveId, setMoveId] = useState<keyof typeof FACE_MOVES>(() => { const m = q.get("move"); return m && m in FACE_MOVES ? m : "face_smile"; });
  const [weak, setWeak] = useState<"left" | "right" | null>(affectedDefault);
  const [exState, setExState] = useState<FaceRepState | null>(null);
  const [calLeft, setCalLeft] = useState(0);
  const ex = useRef<{ runner: FaceExerciseRunner | null; cal: number[]; t0: number; reps: { sym: number | null; outcome: string; start: number; end: number }[]; startedAt: Date; perf0: number } | null>(null);
  const [exResult, setExResult] = useState<{ reps: number; symmetry: number | null; saved: boolean } | null>(null);

  const finishCheck = useCallback(async () => {
    const c = check.current;
    const baseline = loadFaceBaseline();
    const r = compareToBaseline(c.captures, baseline);
    setResult(r);
    setMode("check_result");
    stopStage();
    // The baseline learns only from checks that look like the person's usual face (never absorbs a change).
    if (r.level === "first" || r.level === "similar") {
      const next: FaceBaseline = { ...baseline };
      for (const e of EXPRESSIONS) if (c.captures[e]) next[e] = [...(baseline[e] ?? []), c.captures[e]!].slice(-10);
      localStorage.setItem(BASELINE_KEY, JSON.stringify(next));
    }
    say(t(`face.result.${r.level}.spoken`));
    if (user?.role === "patient" && consents.cloud_sync) {
      const id = crypto.randomUUID();
      await enqueue(user.id, { assessments: [{ id, kind: "face", recorded_at: new Date().toISOString(), summary_score: Math.round(r.maxZ * 100) / 100,
        data: { level: r.level, baseline_checks: r.baselineChecks, drivers: r.drivers.map((d) => ({ ...d, z: Math.round(d.z * 100) / 100, delta: Math.round(d.delta * 1000) / 1000 })),
          unclear: c.unclear, captures: c.captures } }] }).catch(() => undefined);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say, t, user, consents.cloud_sync]);

  const onFrame = useCallback((f0: Frame) => {
    let f = f0;
    if (replay.current) { const r = replay.current; f = { ...f0, face: r.frames[r.i++ % r.frames.length]! }; }
    if (canvasRef.current && videoRef.current) drawFaceOverlay(canvasRef.current, videoRef.current, f.face ?? null);
    const m = modeRef.current;
    const face = f.face ?? null;
    const issue = faceQuality({ face, ...(replay.current ? {} : stats.current) });
    if (m === "check") {
      const c = check.current;
      if (!Number.isFinite(c.startedAt)) c.startedAt = f.tMs;
      setHint(issue);
      if (issue || !face) { c.okSince = NaN; c.frames = []; setCapturing(0); return; }
      const ex = EXPRESSIONS[c.idx]!;
      const cue = EXPRESSION_CUE[ex];
      const making = !cue || (face.blend ? cue(face.blend) : false);
      const timedOut = f.tMs - c.startedAt > EXPRESSION_TIMEOUT_MS;
      if (!making && !timedOut) { c.okSince = NaN; return; }
      if (!Number.isFinite(c.okSince)) c.okSince = f.tMs;
      if (f.tMs - c.okSince < STABLE_MS) return;
      c.frames.push(faceFeatures(face.points, face.aspect, face.blend));
      setCapturing(c.frames.length / CAPTURE_FRAMES);
      if (c.frames.length >= CAPTURE_FRAMES) {
        c.captures[ex] = summariseCapture(c.frames);
        if (!making) c.unclear.push(ex);
        c.frames = []; c.okSince = NaN; c.startedAt = f.tMs; c.idx++;
        setCapturing(0);
        if (c.idx >= EXPRESSIONS.length) { void finishCheck(); return; }
        setExIdx(c.idx);
        say(t(`face.ex.${EXPRESSIONS[c.idx]!}`));
      }
      return;
    }
    if (m === "exercise" && ex.current) {
      const e = ex.current;
      setHint(issue);
      const blend = issue ? null : face?.blend ?? null;
      const move = FACE_MOVES[moveId]!;
      if (!e.runner) {
        // Calibration: do the movement a few times (6 s); rest/target from the person's own range.
        if (!e.t0) e.t0 = f.tMs;
        if (blend) {
          const l = move.left.reduce((s, k) => s + (blend[k] ?? 0), 0) / move.left.length;
          const r = move.right.reduce((s, k) => s + (blend[k] ?? 0), 0) / move.right.length;
          e.cal.push(moveId === "face_lips_side" ? (weak === "left" ? l : weak === "right" ? r : Math.max(l, r)) : (l + r) / 2);
        }
        const left = 6000 - (f.tMs - e.t0);
        setCalLeft(Math.max(0, Math.ceil(left / 1000)));
        if (left <= 0) {
          try {
            const cal = calibrateFromSamples(e.cal, 1);
            e.runner = new FaceExerciseRunner(move, { rest: cal.rest, target: Math.max(cal.target, cal.rest + 0.1) }, weak);
            e.perf0 = f.tMs;
            say(t("face.go"));
          } catch { e.t0 = 0; e.cal = []; say(t("ex.calRetry")); }
        }
        return;
      }
      const s = e.runner.push(blend, f.tMs);
      setExState(s);
      if (s.event && s.event.type !== "aborted") {
        e.reps.push({ sym: s.repSymmetry, outcome: s.event.type, start: s.event.startMs - e.perf0, end: s.event.endMs - e.perf0 });
        if (s.event.type === "rep") say(t("face.goodRep"));
      }
      if (s.reps >= 10) void endExercise();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishCheck, moveId, weak, say, t]);

  const vision = useVision(videoRef, useMemo(() => ["face"] as ("face")[], []), onFrame);
  useEffect(() => {
    if (camera.status === "live" && (modeRef.current === "check" || modeRef.current === "exercise") && vision.status === "idle") void vision.start({ delegate: "GPU" });
  }, [camera.status, vision]);

  function stopStage() { vision.stop(); camera.stop(); tts.cancel(); void exitFullscreen(); }

  async function startStage(next: "check" | "exercise") {
    const r = replayFrames();
    replay.current = r ? { frames: r, i: 0 } : null;
    if (next === "check") { check.current = { idx: 0, okSince: NaN, startedAt: NaN, frames: [], captures: {}, unclear: [] }; setExIdx(0); setResult(null); }
    else { ex.current = { runner: null, cal: [], t0: 0, reps: [], startedAt: new Date(), perf0: 0 }; setExState(null); setExResult(null); }
    flushSync(() => setMode(next));
    void enterFullscreen(stageRef.current);
    say(next === "check" ? t("face.ex.neutral") : t("face.calibrate"));
    await camera.start();
  }

  async function endExercise() {
    const e = ex.current;
    if (!e || modeRef.current !== "exercise") return;
    setMode("exercise_done");
    stopStage();
    const reps = e.reps.filter((r) => r.outcome === "rep").length;
    const syms = e.reps.map((r) => r.sym).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const symmetry = syms.length ? syms[Math.floor(syms.length / 2)]! : null;
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const sessionId = crypto.randomUUID(), endedAt = new Date();
    if (e.reps.length) {
      await addHistory({ id: sessionId, startedAt: e.startedAt.toISOString(), endedAt: endedAt.toISOString(), exercise: moveId, side: weak ?? "both",
        reps, partials: e.reps.length - reps, target: 10, synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
      if (canSync && user) {
        await enqueue(user.id, { sessions: [{ id: sessionId, started_at: e.startedAt.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
          device: { delegate: vision.stats.delegate, fps: vision.stats.fps }, model_versions: { tasks_vision: "1.3.0", face: "face_landmarker@float16" },
          attempts: [{ id: crypto.randomUUID(), exercise_slug: moveId, exercise_version: FACE_MOVES[moveId]!.version, side: weak ?? "both", framing: "face", started_at: e.startedAt.toISOString(),
            ended_at: endedAt.toISOString(), reps_completed: reps, reps_partial: e.reps.length - reps, summary: symmetry !== null ? { symmetry_median: Math.round(symmetry * 1000) / 1000 } : {},
            reps: e.reps.slice(0, 500).map((r, i) => ({ id: crypto.randomUUID(), idx: i, outcome: r.outcome as "rep" | "partial",
              started_ms: Math.max(0, Math.round(r.start)), ended_ms: Math.max(0, Math.round(r.end)), features: (r.sym !== null ? { symmetry: Math.round(r.sym * 1000) / 1000 } : {}) as Record<string, number> })) }] }] }, sessionId).catch(() => undefined);
      }
    }
    setExResult({ reps, symmetry, saved: canSync });
  }

  const exitLabel = t(mode === "exercise" ? "ex.stop" : "common.back");
  const onStage = mode === "check" || mode === "exercise";
  const L = (k: string) => t(k as never);

  return (
    <>
      {mode === "menu" && (
        <Page title={t("face.title")} lead={t("face.lead")}>
          <Card title={t("face.check.title")} actions={<Button variant="primary" icon={ScanFace} onClick={() => void startStage("check")}>{t("face.check.start")}</Button>}>
            <p>{t("face.check.body")}</p>
            <p className="muted">{t("face.check.privacy")}</p>
          </Card>
          <Card title={t("face.exercise.title")} actions={<Button icon={Smile} onClick={() => setMode("exercise_setup")}>{t("face.exercise.choose")}</Button>}>
            <p>{t("face.exercise.body")}</p>
          </Card>
          <Banner tone="warning" title={t("face.urgentTitle")} action={<LinkButton variant="danger" icon={Phone} href="tel:119">{t("sos.call")}</LinkButton>}>
            {t("face.urgent")}
          </Banner>
        </Page>
      )}

      {mode === "check_result" && result && (
        <Page title={t("face.result.title")} lead={t(`face.result.${result.level}`)}
          primary={result.level === "much_different"
            ? <a className="btn btn-danger btn-block btn-call" href="tel:119"><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>
            : <Button variant="primary" block onClick={() => navigate("home")}>{t("common.toHome")}</Button>}
          secondary={<Button block onClick={() => setMode("menu")}>{t("common.back")}</Button>}>
          {result.level === "much_different" && (
            <Banner tone="error" title={t("face.result.urgentTitle")} action={<LinkButton href={href("emergency")} icon={AlertTriangle}>{t("face.result.befast")}</LinkButton>}>
              {t("face.result.urgentBody")}
            </Banner>
          )}
          {result.level === "different" && (
            <Banner tone="warning" action={<LinkButton href={href("emergency")} icon={AlertTriangle}>{t("face.result.befast")}</LinkButton>}>{t("face.result.differentBody")}</Banner>
          )}
          {result.drivers.length > 0 && result.level !== "similar" && (
            <Card title={t("face.result.where")}>
              <ul className="bullets">
                {[...new Set(result.drivers.slice(0, 3).map((d) => d.feature))].map((f) => <li key={f}>{L(`face.region.${f}`)}</li>)}
              </ul>
            </Card>
          )}
          <p className="muted">{t("face.result.checks", { count: result.baselineChecks })}</p>
          <p className="muted">{t("face.result.disclaimer")}</p>
        </Page>
      )}

      {mode === "exercise_setup" && (
        <Page title={t("face.exercise.title")} lead={t("face.exercise.lead")}
          primary={<Button variant="primary" block icon={Play} onClick={() => void startStage("exercise")}>{t("ex.start")}</Button>}
          secondary={<Button block onClick={() => setMode("menu")}>{t("common.back")}</Button>}>
          <ChoiceGroup legend={t("face.exercise.move")} value={moveId} onChange={(v) => setMoveId(v)} columns={1}
            options={Object.keys(FACE_MOVES).map((id) => ({ value: id as keyof typeof FACE_MOVES, label: L(`face.move.${id}`), description: L(`face.move.${id}.desc`) }))} />
          <ChoiceGroup<"left" | "right" | "unknown"> legend={t("face.exercise.weak")} hint={t("face.exercise.weakHint")} value={weak ?? "unknown"}
            onChange={(v) => setWeak(v === "unknown" ? null : v)} options={[
              { value: "right", label: t("side.right") }, { value: "left", label: t("side.left") }, { value: "unknown", label: t("onb.side.unknown") },
            ]} />
          <Banner tone="info">{t("face.exercise.mirror")}</Banner>
        </Page>
      )}

      {mode === "exercise_done" && exResult && (
        <Page title={t("ex.doneTitle")} lead={t("ex.done", { reps: exResult.reps })}
          primary={<Button variant="primary" block icon={Play} onClick={() => setMode("exercise_setup")}>{t("ex.again")}</Button>}
          secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
          <div className="stats">
            <Stat label={t("sum.reps")} value={fmt.number(exResult.reps)} />
            {exResult.symmetry !== null && <Stat label={t("face.symmetry")} value={fmt.percent(Math.min(1, exResult.symmetry))} hint={t("face.symmetryHint")} />}
          </div>
          <Banner tone={exResult.saved ? "ok" : "info"}>{t(exResult.saved ? "ex.savedQueued" : user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>
        </Page>
      )}

      <CameraStage stageRef={stageRef} videoRef={videoRef} canvasRef={canvasRef} camera={camera} hidden={!onStage}
        title={mode === "check" ? t("face.check.title") : L(`face.move.${moveId}`)}
        onExit={() => { if (mode === "exercise") void endExercise(); else { stopStage(); setMode("menu"); } }} exitLabel={exitLabel}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}
        hud={<div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-delegate={vision.stats.delegate ?? ""}>{vision.stats.fps} FPS</div>}>
        {vision.status === "starting" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
        {mode === "check" && vision.status === "running" && (
          <div className="stage-bottom" aria-live="polite" data-testid="face-check" data-step={exIdx}>
            <p className="stage-cue">{t("face.step", { n: exIdx + 1, total: EXPRESSIONS.length })} · {t(`face.ex.${EXPRESSIONS[exIdx]!}`)}</p>
            {hint ? <p className="stage-cue">{t(`face.quality.${hint}`)}</p> : <div className="stage-progress" role="progressbar" aria-label={t("face.capturing")}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(capturing * 100)}><div style={{ width: `${capturing * 100}%` }} /></div>}
          </div>
        )}
        {mode === "exercise" && vision.status === "running" && (
          <>
            {!ex.current?.runner && (
              <div className="stage-center" aria-live="polite"><p className="stage-big">{t("face.calibrate")}</p><p className="stage-huge">{calLeft}</p></div>
            )}
            {ex.current?.runner && (
              <>
                <div className="stage-counter" aria-live="polite" data-testid="rep-count"><span className="stage-huge">{exState?.reps ?? 0}</span><span>/ 10</span></div>
                <div className="stage-bottom">
                  {Number.isFinite(exState?.symmetry ?? NaN) && (
                    <div className="face-meter"><span>{t("face.symmetry")}</span>
                      <Meter label={t("face.symmetry")} value={Math.min(1, exState!.symmetry)} valueText={fmt.percent(Math.min(1, exState!.symmetry))} /></div>
                  )}
                  <p className="stage-cue" aria-live="polite">{hint ? t(`face.quality.${hint}`) : L(`face.move.${moveId}.cue`)}</p>
                </div>
              </>
            )}
          </>
        )}
      </CameraStage>
    </>
  );
}
