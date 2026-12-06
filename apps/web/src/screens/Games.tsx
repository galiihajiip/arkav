/**
 * Hand games (M1): "Bunga Mekar" (open the hand to make a flower bloom) and "Tangkap Kupu-kupu" (reach, pinch to catch,
 * carry, open to release). Engines are in packages/vision/src/games.ts; this screen draws their state on the camera
 * stage. Calm visuals, large targets, gentle celebration, automatic level adaptation; results are saved like exercises.
 */
import {
  BloomGame, CatchGame, calibrateFromSamples, OneEuro, pickHand, pinchCloseness, pinchPoint, ReachPopGame, signal,
  type BloomState, type Calibration, type CatchState, type Frame, type Level, type P2, type PopState, type Side,
} from "@regain/vision";
import { Circle, Flower2, Gamepad2, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PostSessionCheck } from "../safety/SafetyUi";
import { useAuth, usePrefs, useT } from "../app/context";
import { navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, ChoiceGroup, Page, Stat } from "../components/ui";
import { loadCalibration, saveCalibration } from "../hand/handStore";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { useVision } from "../vision/useVision";

type Game = "bloom" | "catch" | "pop" | "balloon";
/** Hold-and-raise games share the BloomGame engine: a calibrated signal must pass the level's target and be held. */
const HOLD_SIGNAL = { bloom: { signal: "hand_openness", calEx: "open_hand" }, balloon: { signal: "arm_elevation", calEx: "shoulder_abduction" } } as const;
const POSE_GAMES = new Set<Game>(["pop", "balloon"]);
type Phase = "setup" | "calibrate" | "play" | "done";
const AUTOCAL_MS = 6000;
const ROUNDS = 10;
const MAX_MS = 180_000;

/** Map a point in video image coordinates to the stage (object-fit: cover, mirrored display). */
function toStage(p: P2, video: HTMLVideoElement | null, stage: HTMLElement | null, mirrored: boolean): P2 {
  if (!video?.videoWidth || !stage) return mirrored ? [1 - p[0], p[1]] : p;
  const W = stage.clientWidth, H = stage.clientHeight;
  const s = Math.max(W / video.videoWidth, H / video.videoHeight);
  const ox = (W - video.videoWidth * s) / 2, oy = (H - video.videoHeight * s) / 2;
  const x = (ox + p[0] * video.videoWidth * s) / W, y = (oy + p[1] * video.videoHeight * s) / H;
  return [mirrored ? 1 - x : x, y];
}

export function GamesScreen() {
  const { t, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const q = useRoute().query;
  const [game, setGame] = useState<Game>((["bloom", "catch", "pop", "balloon"] as Game[]).includes(q.get("g") as Game) ? q.get("g") as Game : "bloom");
  const [amplify, setAmplify] = useState<number>(Math.min(3, Math.max(1, Number(q.get("amp")) || 1)));
  const [pop, setPop] = useState<PopState | null>(null);
  const [side, setSide] = useState<Side>((q.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right"));
  const [level, setLevel] = useState<Level>(1);
  const [phase, setPhaseState] = useState<Phase>("setup");
  const phaseRef = useRef<Phase>("setup");
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const [bloom, setBloom] = useState<BloomState | null>(null);
  const [catchS, setCatchS] = useState<CatchState | null>(null);
  const [cursor, setCursor] = useState<P2 | null>(null);
  const [calLeft, setCalLeft] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<{ success: number; rounds: number; levelStart: Level; levelEnd: Level; saved: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const engine = useRef<{ bloom?: BloomGame; catch?: CatchGame; pop?: ReachPopGame; armLens: number[]; filt: OneEuro; cal: Calibration | null; t0: number; samples: number[];
    rounds: { success: boolean; ms: number }[]; startedAt: Date; lastRoundAt: number; levelStart: Level; level: Level } | null>(null);
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  useEffect(() => { (tts as { enabled: boolean }).enabled = prefs.voice; }, [prefs.voice]);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });

  const flash = useCallback((m: string) => { setMessage(m); say(m); setTimeout(() => setMessage((x) => (x === m ? null : x)), 2500); }, [say]);

  const onFrame = useCallback((f: Frame) => {
    const e = engine.current;
    if (!e) return;
    const ph = phaseRef.current;
    if (ph === "calibrate") {
      // No stored calibration for opening the hand: watch a few open–close movements (6 s).
      if (!e.t0) e.t0 = f.tMs;
      const hs = HOLD_SIGNAL[game as "bloom" | "balloon"];
      const v = signal(hs.signal, f, side);
      if (Number.isFinite(v)) e.samples.push(v);
      const left = AUTOCAL_MS - (f.tMs - e.t0);
      setCalLeft(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        try {
          e.cal = calibrateFromSamples(e.samples, 1);
          saveCalibration(HOLD_SIGNAL[game as "bloom" | "balloon"].calEx, side, e.cal);
          e.lastRoundAt = f.tMs; setPhase("play"); say(t(game === "balloon" ? "game.balloon.go" : "game.bloom.go"));
        } catch { e.t0 = 0; e.samples = []; say(t("ex.calRetry")); }
      }
      return;
    }
    if (ph !== "play") return;
    if (!Number.isFinite(e.lastRoundAt)) e.lastRoundAt = f.tMs;
    const h = pickHand(f, side);
    let ev: string | null = null, adapt: BloomState["adapt"] = null;
    if (e.bloom && e.cal) {
      const raw = signal(HOLD_SIGNAL[game as "bloom" | "balloon"].signal, f, side);
      // Motion amplification (training aid): partial movement reaches further on screen and counts.
      const prog = e.filt.filter((raw - e.cal.rest) / (e.cal.target - e.cal.rest), f.tMs) * amplify;
      const s = e.bloom.push(prog, f.tMs);
      setBloom(s); ev = s.event; adapt = s.adapt;
      if (ev === "bloomed") flash(t(game === "balloon" ? "game.balloon.yes" : "game.bloom.yes", { count: s.bloomed }));
    } else if (e.pop) {
      const P = (i: number): P2 | null => {
        const q = f.pose?.[i];
        return q && q.visibility >= 0.5 ? toStage([q.x, q.y], videoRef.current, stageRef.current, true) : null;
      };
      const [sh, el, wr] = side === "left" ? [P(11), P(13), P(15)] : [P(12), P(14), P(16)];
      if (sh && el && wr) {
        e.armLens.push(Math.hypot(el[0] - sh[0], el[1] - sh[1]) + Math.hypot(wr[0] - el[0], wr[1] - el[1]));
        if (e.armLens.length > 60) e.armLens.shift();
      }
      const arm = e.armLens.length ? [...e.armLens].sort((a, b) => a - b)[Math.floor(e.armLens.length / 2)]! : 0.3;
      const s = e.pop.push(sh, wr, arm, f.tMs);
      setPop(s); ev = s.event === "popped" ? "released" : s.event; adapt = s.adapt;
      if (s.event === "popped") flash(t("game.pop.yes", { count: s.popped }));
    } else if (e.catch) {
      const pp = pinchPoint(h);
      const pt = pp ? toStage(pp, videoRef.current, stageRef.current, true) : null;
      const s = e.catch.push(pt, pinchCloseness(h), f.tMs);
      setCatchS(s); setCursor(s.cursor); ev = s.event; adapt = s.adapt;
      if (ev === "caught") flash(t("game.catch.caught"));
      if (ev === "released") flash(t("game.catch.yes", { count: s.caught }));
      if (ev === "dropped") flash(t("game.catch.dropped"));
    }
    if (ev === "bloomed" || ev === "missed" || ev === "released" || ev === "timeout") {
      e.rounds.push({ success: ev === "bloomed" || ev === "released", ms: f.tMs - e.lastRoundAt });
      e.lastRoundAt = f.tMs;
    }
    if (adapt?.changed) { e.level = adapt.level; flash(t(adapt.changed === "up" ? "game.levelUp" : "game.levelDown", { level: adapt.level })); }
    const successes = e.rounds.filter((r) => r.success).length;
    if (successes >= ROUNDS || f.tMs - e.t0 > MAX_MS) void end();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, t, flash, say, game, amplify]);

  const models = useMemo(() => (POSE_GAMES.has(game) ? ["pose"] : ["hand"]) as ("hand" | "pose")[], [game]);
  const vision = useVision(videoRef, models, onFrame);
  useEffect(() => {
    if (camera.status === "live" && phaseRef.current !== "setup" && phaseRef.current !== "done" && vision.status === "idle") void vision.start({ delegate: "GPU" });
  }, [camera.status, vision]);

  async function start() {
    const hold = game === "bloom" || game === "balloon";
    const cal = hold ? loadCalibration(HOLD_SIGNAL[game].calEx, side) : null;
    engine.current = { bloom: hold ? new BloomGame(level) : undefined, catch: game === "catch" ? new CatchGame(level, Date.now() % 100000, side) : undefined,
      pop: game === "pop" ? new ReachPopGame(level, Date.now() % 100000, side, amplify) : undefined, armLens: [],
      filt: new OneEuro(1.2, 0.03), cal, t0: 0, samples: [], rounds: [], startedAt: new Date(), lastRoundAt: NaN, levelStart: level, level };
    setBloom(null); setCatchS(null); setPop(null); setResult(null); setMessage(null);
    const needCal = hold && !cal;
    flushSync(() => setPhase(needCal ? "calibrate" : "play"));
    void enterFullscreen(stageRef.current);
    say(needCal ? t(game === "balloon" ? "game.balloon.calibrate" : "game.bloom.calibrate")
      : t(game === "bloom" ? "game.bloom.go" : game === "balloon" ? "game.balloon.go" : game === "pop" ? "game.pop.go" : "game.catch.go"));
    if (!needCal && engine.current) engine.current.t0 = performance.now();
    await camera.start();
  }

  async function end() {
    const e = engine.current;
    if (!e || phaseRef.current === "done") return;
    setPhase("done");
    vision.stop(); camera.stop(); void exitFullscreen();
    const success = e.rounds.filter((r) => r.success).length;
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const slug = `game_${game}`;
    const endedAt = new Date();
    const sessionId = crypto.randomUUID();
    if (e.rounds.length) {
      try {
        await addHistory({ id: sessionId, startedAt: e.startedAt.toISOString(), endedAt: endedAt.toISOString(), exercise: slug, side,
          reps: success, partials: e.rounds.length - success, target: ROUNDS, synced: canSync ? "queued" : "local_only" });
        if (canSync && user) {
          let tms = 0;
          await enqueue(user.id, { sessions: [{ id: sessionId, started_at: e.startedAt.toISOString(), ended_at: endedAt.toISOString(),
            client_updated_at: endedAt.toISOString(), device: { delegate: vision.stats.delegate, fps: vision.stats.fps }, model_versions: { tasks_vision: "1.3.0", game: `${slug}@1` },
            attempts: [{ id: crypto.randomUUID(), exercise_slug: slug, exercise_version: 1, side, framing: "close_up",
              started_at: e.startedAt.toISOString(), ended_at: endedAt.toISOString(), reps_completed: success, reps_partial: e.rounds.length - success,
              summary: { level_start: e.levelStart, level_end: e.level, rounds: e.rounds.length, ...(amplify > 1 ? { amplify } : {}) },
              reps: e.rounds.slice(0, 500).map((r, i) => ({ id: crypto.randomUUID(), idx: i, outcome: r.success ? "rep" as const : "partial" as const,
                started_ms: Math.round(tms), ended_ms: Math.round((tms += Math.max(0, r.ms))), features: { round_ms: Math.round(r.ms) } })) }] }] }, sessionId);
        }
      } catch (x) { console.warn("game result not stored", x); }
    }
    setResult({ success, rounds: e.rounds.length, levelStart: e.levelStart, levelEnd: e.level, saved: canSync });
    say(t("game.doneSpoken", { count: success }));
  }

  if (phase === "done" && result) {
    return (
      <Page title={t("game.doneTitle")} lead={t(result.success ? "game.doneLead" : "game.doneLeadNone", { count: result.success })}
        primary={<Button variant="primary" block icon={Play} onClick={() => setPhase("setup")}>{t("game.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        <Card>
          <div className="stats">
            <Stat label={t(`game.${game}.count`)} value={fmt.number(result.success)} />
            <Stat label={t("game.level")} value={`${result.levelStart} → ${result.levelEnd}`} />
          </div>
        </Card>
        <PostSessionCheck sessionId={null} />
        <Banner tone={result.saved ? "ok" : "info"}>{t(result.saved ? "ex.savedQueued" : user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>
      </Page>
    );
  }

  const onStage = phase === "calibrate" || phase === "play";
  return (
    <>
      {phase === "setup" && (
        <Page title={t("game.title")} lead={t("game.lead")}
          primary={<Button variant="primary" block icon={Gamepad2} onClick={() => void start()}>{t("game.start")}</Button>}
          secondary={<Button block onClick={() => navigate("home")}>{t("common.back")}</Button>}>
          <ChoiceGroup legend={t("game.chooseHand")} value={game} onChange={setGame} columns={1} options={[
            { value: "bloom", label: t("game.bloom"), description: t("game.bloom.desc") },
            { value: "catch", label: t("game.catch"), description: t("game.catch.desc") },
          ]} />
          <ChoiceGroup legend={t("game.chooseArm")} value={game} onChange={setGame} columns={1} options={[
            { value: "pop", label: t("game.pop"), description: t("game.pop.desc") },
            { value: "balloon", label: t("game.balloon"), description: t("game.balloon.desc") },
          ]} />
          {POSE_GAMES.has(game) && <Banner tone="info">{t("ex.framing.body")}</Banner>}
          <ChoiceGroup legend={t("ex.side")} value={side} onChange={setSide}
            options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
          <ChoiceGroup<Level> legend={t("game.startLevel")} hint={t("game.levelHint")} value={level} onChange={setLevel} options={[
            { value: 1, label: t("game.level1") }, { value: 2, label: t("game.level2") }, { value: 3, label: t("game.level3") },
          ]} />
          <ChoiceGroup legend={t("ex.amplify")} hint={t("ex.amplifyHint")} value={amplify} onChange={setAmplify} options={[
            { value: 1, label: t("ex.amplifyOff") }, { value: 1.5, label: "1,5×" }, { value: 2, label: "2×" },
          ]} />
        </Page>
      )}
      <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} hidden={!onStage}
        title={t(`game.${game}`)} badge={amplify > 1 ? t("ex.amplifyBadge", { x: String(amplify).replace(".", lang === "id" ? "," : ".") }) : undefined} onExit={() => void (phase === "play" ? end() : (vision.stop(), camera.stop(), void exitFullscreen(), setPhase("setup")))}
        exitLabel={t(phase === "play" ? "game.finish" : "common.back")}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}
        hud={<div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-delegate={vision.stats.delegate ?? ""}>{vision.stats.fps} FPS</div>}>
        {vision.status === "starting" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
        {phase === "calibrate" && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="stage-big">{t(game === "balloon" ? "game.balloon.calibrate" : "game.bloom.calibrate")}</p>
            <p className="stage-huge">{calLeft}</p>
          </div>
        )}
        {phase === "play" && game === "bloom" && (
          <div className="game-layer" data-testid="game-bloom" data-bloomed={bloom?.bloomed ?? 0}>
            <Flower open={bloom?.bloom ?? 0} hold={bloom?.holdProgress ?? 0} />
            <div className="stage-counter" aria-live="polite"><Flower2 aria-hidden="true" /> <span className="stage-huge">{bloom?.bloomed ?? 0}</span></div>
            <p className="stage-cue game-hint">{bloom?.phase === "bloomed" ? t("game.bloom.close") : t("game.bloom.open")}</p>
          </div>
        )}
        {phase === "play" && game === "balloon" && (
          <div className="game-layer" data-testid="game-balloon" data-lifted={bloom?.bloomed ?? 0}>
            <div className="game-target-line" aria-hidden="true" />
            <div className="game-balloon" style={{ bottom: `${12 + 62 * (bloom?.bloom ?? 0)}%` }} aria-hidden="true"><Balloon hold={bloom?.holdProgress ?? 0} /></div>
            <div className="stage-counter" aria-live="polite"><span className="stage-huge">{bloom?.bloomed ?? 0}</span></div>
            <p className="stage-cue game-hint">{bloom?.phase === "bloomed" ? t("game.balloon.lower") : t("game.balloon.raise")}</p>
          </div>
        )}
        {phase === "play" && game === "pop" && pop && (
          <div className="game-layer" data-testid="game-pop" data-popped={pop.popped}>
            <div className="game-bubble" style={{ ...pos(pop.bubble), width: `${pop.bubbleR * 200}vmin`, height: `${pop.bubbleR * 200}vmin` }} aria-hidden="true">
              <span style={{ transform: `scale(${pop.touching})` }} />
            </div>
            {pop.cursor && <div className="game-cursor" style={pos(pop.cursor)} aria-hidden="true" />}
            <div className="stage-counter" aria-live="polite"><Circle aria-hidden="true" /> <span className="stage-huge">{pop.popped}</span></div>
            <p className="stage-cue game-hint">{t("game.pop.reach")}</p>
          </div>
        )}
        {phase === "play" && game === "catch" && catchS && (
          <div className="game-layer" data-testid="game-catch" data-caught={catchS.caught}>
            <div className="game-drop" style={pos(catchS.drop)} aria-hidden="true"><Flower open={1} hold={0} small /></div>
            <div className={`game-butterfly ${catchS.phase === "carry" ? "carried" : ""}`} style={pos(catchS.target)} aria-hidden="true"><Butterfly /></div>
            {cursor && <div className={`game-cursor ${catchS.grabbing ? "grab" : ""}`} style={pos(cursor)} aria-hidden="true" />}
            <div className="stage-counter" aria-live="polite"><span className="stage-huge">{catchS.caught}</span></div>
            <p className="stage-cue game-hint">{t(catchS.phase === "carry" ? "game.catch.carry" : "game.catch.reach")}</p>
          </div>
        )}
        {message && <p className="game-message" role="status">{message}</p>}
      </CameraStage>
    </>
  );
}

const pos = (p: P2) => ({ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` });

/** Original flower: petals open with `open` (0..1); a ring fills while holding. */
function Flower({ open, hold, small }: { open: number; hold: number; small?: boolean }) {
  const petals = 8;
  const o = Math.max(0, Math.min(1, open));
  return (
    <svg className={`game-flower ${small ? "small" : ""}`} viewBox="-100 -100 200 200" aria-hidden="true">
      {hold > 0 && <circle r="92" className="game-hold" style={{ strokeDasharray: `${hold * 578} 578` }} />}
      {Array.from({ length: petals }, (_, i) => (
        <ellipse key={i} cx="0" cy={-28 - 22 * o} rx={12 + 14 * o} ry={22 + 26 * o} className="game-petal"
          transform={`rotate(${(360 / petals) * i}) `} style={{ opacity: 0.35 + 0.65 * o }} />
      ))}
      <circle r={16 + 6 * o} className="game-center" />
    </svg>
  );
}

function Balloon({ hold }: { hold: number }) {
  return (
    <svg className="game-balloon-svg" viewBox="-50 -60 100 150" aria-hidden="true">
      {hold > 0 && <circle r="56" cy="-4" className="game-hold" style={{ strokeDasharray: `${hold * 352} 352` }} />}
      <ellipse cx="0" cy="-4" rx="38" ry="46" className="game-balloon-body" />
      <path d="M0 42 q-6 20 4 40" className="game-balloon-string" />
    </svg>
  );
}

function Butterfly() {
  return (
    <svg className="game-bfly" viewBox="-50 -40 100 80" aria-hidden="true">
      <ellipse cx="-22" cy="-12" rx="22" ry="18" className="game-wing" />
      <ellipse cx="22" cy="-12" rx="22" ry="18" className="game-wing" />
      <ellipse cx="-16" cy="14" rx="14" ry="12" className="game-wing2" />
      <ellipse cx="16" cy="14" rx="14" ry="12" className="game-wing2" />
      <rect x="-3" y="-24" width="6" height="46" rx="3" className="game-body" />
    </svg>
  );
}
