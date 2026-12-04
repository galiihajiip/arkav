import {
  calibrateFromSamples, EXERCISES, ExerciseRunner, exerciseById, signal, type ExerciseDefinition, type Frame,
  type Framing, type RunnerState, type Side,
} from "@regain/vision";
import { useCallback, useMemo, useRef, useState } from "react";
import { t, type Lang } from "../i18n";
import { useVision } from "../vision/useVision";
import { drawOverlay } from "./overlay";

type Phase = "setup" | "cal_rest" | "cal_target" | "run" | "done";
const CAL_MS = 3000;
const AUTOCAL_MS = 8000; // demo mode watches several repetitions before setting the target

function speak(text: string, lang: Lang) {
  if (!("speechSynthesis" in window) || localStorage.getItem("regain.voice") === "off") return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "id" ? "id-ID" : "en-US";
  u.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export function ExerciseScreen({ lang, onExit }: { lang: Lang; onExit: () => void }) {
  const params = new URLSearchParams(location.hash.split("?")[1] ?? "");
  const autocal = params.get("autocal") === "1"; // demo/test mode: calibrate from the first seconds (labelled in UI)
  const [exId, setExId] = useState(params.get("ex") ?? "open_hand");
  const [side, setSide] = useState<Side>((params.get("side") as Side) ?? "right");
  const def = exerciseById(exId) as ExerciseDefinition;
  const framing: Framing = def.signals.close_up ? "close_up" : "upper_body";
  const models = useMemo(() => (def.needsHand ? (framing === "close_up" ? ["hand"] : ["hand", "pose"]) : ["pose"]) as ("hand" | "pose")[], [def, framing]);

  const [phase, setPhase] = useState<Phase>("setup");
  const [state, setState] = useState<RunnerState | null>(null);
  const [calMsgLeft, setCalMsgLeft] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("setup");
  const samples = useRef<{ rest: number[]; target: number[]; t0: number }>({ rest: [], target: [], t0: 0 });
  const runner = useRef<ExerciseRunner | null>(null);
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  const L = (x: { id: string; en: string }) => x[lang];

  const onFrame = useCallback((f: Frame) => {
    if (canvasRef.current && vision.videoRef.current) drawOverlay(canvasRef.current, vision.videoRef.current, f);
    const raw = signal(def.signals[framing]!, f, side);
    const ph = phaseRef.current;
    const s = samples.current;
    if (ph === "cal_rest" || ph === "cal_target") {
      if (!s.t0) s.t0 = f.tMs;
      const left = (autocal ? AUTOCAL_MS : CAL_MS) - (f.tMs - s.t0);
      setCalMsgLeft(Math.max(0, Math.ceil(left / 1000)));
      if (Number.isFinite(raw)) (ph === "cal_rest" ? s.rest : s.target).push(raw);
      if (left <= 0) {
        s.t0 = 0;
        if (ph === "cal_rest" && !autocal) { setP("cal_target"); speak(t(lang, "ex.calTarget"), lang); return; }
        try {
          const vals = autocal ? s.rest : [...s.rest, ...s.target];
          const cal = calibrateFromSamples(vals, def.direction);
          runner.current = new ExerciseRunner(def, { side, framing, calibration: cal });
          setP("run");
          speak(L(def.cues.start), lang);
        } catch {
          s.rest = []; s.target = [];
          setP("cal_rest");
          speak(t(lang, "ex.calRetry"), lang);
        }
      }
      return;
    }
    if (ph === "run" && runner.current) {
      const st = runner.current.push(f);
      setState(st);
      if (st.cue) speak(L(st.cue), lang);
      if (st.reps >= def.defaultSets.reps) { setP("done"); speak(t(lang, "ex.doneSpeak", { reps: st.reps }), lang); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, framing, side, lang, autocal]);

  const vision = useVision(models, onFrame);

  async function begin() {
    const el = stageRef.current;
    try { await el?.requestFullscreen?.({ navigationUI: "hide" }); } catch { /* iOS: pseudo-fullscreen via CSS */ }
    samples.current = { rest: [], target: [], t0: 0 };
    setP("cal_rest");
    speak(autocal ? t(lang, "ex.autocal") : t(lang, "ex.calRest"), lang);
    const d = params.get("delegate");
    await vision.start({ delegate: d === "CPU" || d === "GPU" ? d : "GPU", poseVariant: params.get("pose") === "lite" ? "lite" : "full" });
  }
  function finish() {
    vision.stop();
    if (document.fullscreenElement) void document.exitFullscreen();
    setP("setup");
    setState(null);
    onExit();
  }

  const progress = Math.max(0, Math.min(1, state?.progress ?? 0));
  return (
    <main>
      {phase === "setup" && (
        <section className="card">
          <h1>{t(lang, "ex.title")}</h1>
          <fieldset>
            <legend>{t(lang, "ex.choose")}</legend>
            <div className="row">
              {EXERCISES.map((e) => (
                <button key={e.id} className="choice" aria-pressed={exId === e.id} onClick={() => setExId(e.id)}>{L(e.title)}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t(lang, "ex.side")}</legend>
            <div className="row">
              {(["left", "right"] as const).map((s) => (
                <button key={s} className="choice" aria-pressed={side === s} onClick={() => setSide(s)}>{t(lang, `ex.side.${s}`)}</button>
              ))}
            </div>
          </fieldset>
          <p>{L(def.instruction)}</p>
          <p className="muted">⚠️ {L(def.safety)}</p>
          <p className="muted">{t(lang, framing === "close_up" ? "ex.framing.close" : "ex.framing.body")}</p>
          <button className="primary" onClick={begin}>{t(lang, "ex.start")}</button>
          <button className="choice" style={{ width: "100%", marginTop: "0.75rem" }} onClick={onExit}>{t(lang, "ex.back")}</button>
        </section>
      )}

      <div ref={stageRef} className={`stage ${phase === "setup" ? "hidden" : ""}`} data-testid="stage">
        <video ref={vision.videoRef} className="stage-video" playsInline muted />
        <canvas ref={canvasRef} className="stage-overlay" aria-hidden="true" />
        <div className="stage-top">
          {autocal && <span className="badge">{t(lang, "ex.demoBadge")}</span>}
          <span className="stage-title">{L(def.title)}</span>
        </div>

        {vision.status === "starting" && <div className="stage-center">{t(lang, "ex.loading")}</div>}
        {vision.error && (
          <div className="stage-center" role="alert">
            <p>{t(lang, `cam.${vision.error}`)}</p>
            <button className="primary" onClick={finish}>{t(lang, "ex.back")}</button>
          </div>
        )}
        {(phase === "cal_rest" || phase === "cal_target") && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="big">{autocal ? t(lang, "ex.autocal") : t(lang, phase === "cal_rest" ? "ex.calRest" : "ex.calTarget")}</p>
            <p className="huge">{calMsgLeft}</p>
          </div>
        )}
        {phase === "run" && state && (
          <>
            <div className="stage-counter" aria-live="polite" data-testid="rep-count">
              <span className="huge">{state.reps}</span><span>/ {def.defaultSets.reps}</span>
            </div>
            <div className="stage-bottom">
              <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="cue" aria-live="polite">
                {state.quality.ok ? (state.cue ? L(state.cue) : "") : t(lang, `quality.${state.quality.issue ?? "no_hand"}`)}
              </p>
            </div>
          </>
        )}
        {phase === "done" && (
          <div className="stage-center">
            <p className="big">{t(lang, "ex.done", { reps: state?.reps ?? 0 })}</p>
          </div>
        )}
        <button className="stage-stop" onClick={finish}>{phase === "done" ? t(lang, "ex.finish") : t(lang, "ex.stop")}</button>
        <div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-infer={vision.stats.inferMs} data-delegate={vision.stats.delegate ?? ""}>
          {vision.stats.fps} FPS · {vision.stats.inferMs} ms · {vision.stats.delegate}
        </div>
      </div>
    </main>
  );
}
