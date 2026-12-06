/**
 * Mirror therapy (M6), 2D on a phone, tablet or laptop camera. The healthy side's half of the selfie view is reflected
 * onto the affected side across a seam on the person's own midline, so the person sees "both" limbs moving well while
 * moving the healthy one (and the affected one as far as they can). Paced sets with a metronome and voice, rests,
 * then "your turn" without the mirror, which records the affected side's best effort. Tracking runs on the real frames
 * the whole time (packages/vision/src/mirror.ts). Fullscreen; frames never leave the device.
 */
import {
  midlineX, MIRROR_MOVES, mirrorLayout, mirrorMove, mirrorSignal, MirrorSession, otherSide, SeamTracker,
  type Frame, type MirrorMove, type MirrorResult, type MirrorTick, type Side,
} from "@regain/vision";
import { ChevronLeft, ChevronRight, FlipHorizontal2, Play, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PostSessionCheck } from "../safety/SafetyUi";
import { useAuth, usePrefs, useT } from "../app/context";
import { useRoute } from "../app/router";
import { beep } from "../audio/beep";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, ChoiceGroup, Page, Stat } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { SETTLED_RESULTS, useVision } from "../vision/useVision";

type Comfort = "fine" | "sore" | "painful";
const SEAM_STEP = 0.03;

/**
 * "Show, then do": an animated side-by-side of what the person does (healthy side moves, weaker side as much as it can)
 * and what the screen shows (both sides move: the weaker one is the reflection). Hands for close-up moves, a seated
 * figure for arm moves. Pure CSS animation; static with arrows when the person prefers reduced motion.
 */
function MirrorDemo({ framing, affected }: { framing: "close_up" | "upper_body"; affected: Side }) {
  const { t } = useT();
  const healthy = otherSide(affected);
  const limb = t(framing === "close_up" ? "mirror.limb.hand" : "mirror.limb.arm");
  const side = (s: Side) => t(`mirror.sideWord.${s}` as "mirror.sideWord.left");
  // Selfie view: the person's left side is on the left of the screen.
  const order: Side[] = ["left", "right"];
  const Limb = ({ moving, faded, reflect }: { moving: boolean; faded?: boolean; reflect?: boolean }) => framing === "close_up"
    ? <span className={`md-hand ${moving ? "md-move" : ""} ${faded ? "md-faded" : ""} ${reflect ? "md-reflect" : ""}`} aria-hidden="true"><span className="md-open">🖐️</span><span className="md-closed">✊</span></span>
    : <span className={`md-arm ${moving ? "md-move" : ""} ${faded ? "md-faded" : ""}`} aria-hidden="true"><span className="md-armline" /></span>;
  const panel = (title: string, mode: "do" | "see") => (
    <figure className="md-panel" data-mode={mode}>
      <figcaption className="md-title">{title}</figcaption>
      <div className={`md-stage md-${framing}`}>
        {framing === "upper_body" && <span className="md-body" aria-hidden="true" />}
        {order.map((s) => {
          const isHealthy = s === healthy;
          const moving = isHealthy || mode === "see";
          return (
            <div key={s} className={`md-side md-${s}`}>
              <Limb moving={moving} faded={mode === "do" && !isHealthy} reflect={mode === "see" && !isHealthy} />
              <span className={`md-tag ${mode === "see" && !isHealthy ? "md-tag-reflect" : ""}`}>
                {mode === "do"
                  ? t(isHealthy ? "mirror.demo.moves" : "mirror.demo.still", { limb, side: side(s) })
                  : isHealthy ? t("mirror.demo.moves", { limb, side: side(s) }) : t("mirror.demo.reflection", { limb, side: side(s) })}
              </span>
            </div>
          );
        })}
        {mode === "see" && <span className="md-seam" aria-hidden="true" />}
      </div>
    </figure>
  );
  return (
    <div className="mirror-demo" data-testid="mirror-demo">
      {panel(t("mirror.demo.do"), "do")}
      <span className="md-arrow" aria-hidden="true">→</span>
      {panel(t("mirror.demo.see"), "see")}
      <p className="md-caption">{t("mirror.demoCaption", { limb, affected: side(affected), healthy: side(healthy) })}</p>
    </div>
  );
}

export function MirrorScreen() {
  const { t, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const q = useRoute().query;
  const [moveId, setMoveId] = useState<string>(mirrorMove(q.get("move") ?? "")?.id ?? "mirror_open_hand");
  const [affected, setAffected] = useState<Side>((q.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right"));
  const [phase, setPhase] = useState<"setup" | "live" | "result">("setup");
  const [tick, setTick] = useState<MirrorTick | null>(null);
  const [result, setResult] = useState<(MirrorResult & { fps: number }) | null>(null);
  const [comfort, setComfort] = useState<Comfort | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [fps, setFps] = useState(0);
  const move = mirrorMove(moveId) as MirrorMove;
  // Short sets for tests and demos: ?quick=1
  const quick = q.get("quick") === "1";
  const effMove = quick ? { ...move, reps: 2, sets: 1, restSec: 2, ownReps: 2, paceSec: 3 } : move;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const session = useRef<MirrorSession | null>(null);
  const seam = useRef(new SeamTracker());
  const tickRef = useRef<MirrorTick | null>(null);
  const frames = useRef({ n: 0, since: 0, total: 0, t0: 0 });
  const startedAt = useRef(new Date());
  const lastAffectedSeen = useRef(0);
  const [affectedSeen, setAffectedSeen] = useState(false);
  const [seamInfo, setSeamInfo] = useState<{ x: number; keep: "left" | "right" } | null>(null);
  const lastHalf = useRef("");

  // The session clock starts once tracking results flow and the GPU/CPU choice has settled (a slow GPU is swapped for
  // the CPU, which can take several seconds on some laptops), so no set goes unmeasured.
  const tracking = useRef(false);
  const results = useRef(0);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  const healthy = otherSide(affected);
  const limb = t(move.framing === "close_up" ? "mirror.limb.hand" : "mirror.limb.arm");
  const sideWord = (x: Side) => t(`mirror.sideWord.${x}` as "mirror.sideWord.left");

  const onFrame = useCallback((f: Frame) => {
    // The session clock starts once tracking has settled (after the GPU/CPU choice), so no set goes unmeasured.
    if (++results.current >= SETTLED_RESULTS) tracking.current = true;
    const s = session.current, k = tickRef.current;
    if (!s || !k) return;
    seam.current.update(midlineX(f, effMove.framing));
    const a = mirrorSignal(effMove, f, affected);
    if (Number.isFinite(a)) lastAffectedSeen.current = performance.now();
    s.observe(k, mirrorSignal(effMove, f, healthy), a);
  }, [effMove, affected, healthy]);
  const vision = useVision(videoRef, [effMove.framing === "upper_body" ? "pose" : "hand"], onFrame);
  useEffect(() => { if (camera.status === "live" && phase === "live" && vision.status === "idle") void vision.start({ delegate: "GPU" }); }, [camera.status, phase, vision]);

  // Render loop: draw the mirrored composite, advance the session clock, play cues.
  useEffect(() => {
    if (phase !== "live") return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const s = session.current, v = videoRef.current, c = canvasRef.current, st = stageRef.current;
      if (!s || !v || !c || !st) return;
      if (!tracking.current) { tickRef.current = null; return; } // "Preparing…" until the tracker runs
      const k = s.tick(performance.now());
      tickRef.current = k;
      for (const cue of k.cues) {
        if (cue === "beat") beep(660, 90);
        if (cue === "go") { beep(520, 160); say(t(`mirror.cue.${effMove.id}` as never)); }
        if (cue === "set_end") { beep(880, 200); say(t("mirror.rest")); }
        if (cue === "own_start") { beep(520, 160); say(t("mirror.ownStart", { side: t(`mirror.sideWord.${affected}` as never) })); }
      }
      setTick((prev) => (prev && prev.phase === k.phase && prev.rep === k.rep && prev.set === k.set && prev.restLeftSec === k.restLeftSec && Math.abs(prev.beat - k.beat) < 0.04 ? prev : k));
      if (k.phase === "done") { void end(false); return; }
      if (!v.videoWidth || camera.status !== "live") return;
      const dpr = Math.min(2, devicePixelRatio || 1), W = st.clientWidth, H = st.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const g = c.getContext("2d");
      if (!g) return;
      const L = mirrorLayout({ vw: v.videoWidth, vh: v.videoHeight, W, H, seamImageX: seam.current.value, affected });
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.dataset.seam = L.seam.toFixed(1); // for tests: where the reflection line is, in CSS px
      // Speak the action word at the start of each half of a beat ("Buka" … "Tutup"), so the person can follow by ear.
      if (k.phase === "mirror" || k.phase === "own") {
        const half = `${k.phase}:${k.set}:${k.rep}:${k.beat < 0.5 ? "out" : "back"}`;
        if (half !== lastHalf.current) {
          lastHalf.current = half;
          if (!k.cues.includes("go") && !k.cues.includes("own_start")) say(t(`mirror.${k.beat < 0.5 ? "out" : "back"}.${effMove.id}` as never));
        }
      }
      // Selfie view (as everywhere else in the app).
      g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(v, L.dx, L.dy, L.dw, L.dh); g.restore();
      const mirroring = k.phase === "mirror" || (k.phase === "rest" && k.set < effMove.sets - 1);
      if (mirroring) {
        // The affected half shows the healthy half reflected about the seam (= the unmirrored video, shifted).
        g.save();
        g.beginPath();
        if (L.keep === "right") g.rect(0, 0, L.seam, H); else g.rect(L.seam, 0, W - L.seam, H);
        g.clip();
        g.drawImage(v, L.dx + L.shift, L.dy, L.dw, L.dh);
        g.restore();
        const grad = g.createLinearGradient(L.seam - 16, 0, L.seam + 16, 0);
        grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(0.5, "rgba(0,0,0,0.28)"); grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad; g.fillRect(L.seam - 16, 0, 32, H);
      }
      const fr = frames.current, now = performance.now();
      fr.n++; fr.total++;
      if (!fr.t0) fr.t0 = now;
      if (!seamInfo || now - fr.since >= 1000) setSeamInfo((p) => (p && Math.abs(p.x - L.seam) < 4 && p.keep === L.keep ? p : { x: L.seam, keep: L.keep }));
      if (now - fr.since >= 1000) { setFps(Math.round((fr.n * 1000) / (now - fr.since || 1))); fr.n = 0; fr.since = now; setAffectedSeen(now - lastAffectedSeen.current < 1500); }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, affected, effMove, camera.status]);

  async function start() {
    session.current = new MirrorSession(effMove);
    seam.current = new SeamTracker();
    tickRef.current = null;
    tracking.current = false;
    results.current = 0;
    frames.current = { n: 0, since: performance.now(), total: 0, t0: 0 };
    startedAt.current = new Date();
    setResult(null); setComfort(null); setSaved(null); setSeamInfo(null); lastHalf.current = "";
    flushSync(() => setPhase("live")); // the stage must exist before fullscreen is requested (within the tap)
    void enterFullscreen(stageRef.current, effMove.framing === "upper_body" ? undefined : "landscape");
    say(t("mirror.intro", { side: t(`mirror.sideWord.${healthy}` as never) }));
    await camera.start();
  }

  async function end(stopped: boolean) {
    const s = session.current;
    if (!s) return;
    if (stopped) s.stop(performance.now());
    session.current = null;
    vision.stop(); camera.stop(); tts.cancel(); void exitFullscreen();
    const fr = frames.current;
    const meanFps = fr.t0 ? Math.round((fr.total * 1000) / Math.max(1, performance.now() - fr.t0)) : 0;
    const r = { ...s.result(), fps: meanFps };
    setResult(r);
    setPhase("result");
    say(t("mirror.done"));
  }

  async function save(c: Comfort) {
    setComfort(c);
    const r = result;
    if (!r) return;
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const endedAt = new Date(), sessionId = crypto.randomUUID();
    await addHistory({ id: sessionId, startedAt: startedAt.current.toISOString(), endedAt: endedAt.toISOString(), exercise: move.id, side: affected,
      reps: r.beatsFollowed, partials: r.beats - r.beatsFollowed, target: effMove.reps * effMove.sets, synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
    if (canSync && user) {
      const num = (x: number) => (Number.isFinite(x) ? x : undefined);
      const features = (o: Record<string, number | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, number>;
      const dur = Math.max(0, endedAt.getTime() - startedAt.current.getTime());
      await enqueue(user.id, { sessions: [{ id: sessionId, started_at: startedAt.current.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
        device: { delegate: vision.stats.delegate, fps: r.fps, infer_ms: vision.stats.inferMs, app_version: "web" },
        model_versions: { tasks_vision: "1.3.0", exercise: `${move.id}@${move.version}` },
        attempts: [{
          id: crypto.randomUUID(), exercise_slug: move.id, exercise_version: move.version, side: affected, framing: move.framing,
          started_at: startedAt.current.toISOString(), ended_at: endedAt.toISOString(),
          reps_completed: r.beatsFollowed, reps_partial: Math.max(0, r.beats - r.beatsFollowed), reps_aborted: 0,
          summary: { comfort: c, sets_done: r.setsDone, mirror_fps: r.fps, quick: quick ? 1 : 0 },
          reps: [
            { id: crypto.randomUUID(), idx: 0, outcome: "rep" as const, started_ms: 0, ended_ms: dur,
              features: features({ segment: 0, beats: r.beats, beats_followed: r.beatsFollowed, healthy_range: num(r.healthyRange), affected_range_mirror: num(r.affectedRangeMirror) }) },
            { id: crypto.randomUUID(), idx: 1, outcome: Number.isFinite(r.affectedRangeOwn) ? "rep" as const : "partial" as const, started_ms: 0, ended_ms: dur,
              features: features({ segment: 1, affected_range_own: num(r.affectedRangeOwn), own_vs_healthy: num(r.ownVsHealthy), affected_seen_share: r.affectedSeenShare }) },
          ],
        }] }] }, sessionId).catch(() => undefined);
    }
    setSaved(canSync);
  }

  // ----- Setup -----
  if (phase === "setup") {
    const steps = [
      t(`mirror.s1.${move.framing}` as "mirror.s1.close_up", { healthy: sideWord(healthy), affected: sideWord(affected) }),
      t("mirror.s2", { out: t(`mirror.out.${move.id}` as never), back: t(`mirror.back.${move.id}` as never), limb, healthy: sideWord(healthy) }),
      t("mirror.s3", { limb, affected: sideWord(affected) }),
      t("mirror.s4", { limb, affected: sideWord(affected) }),
    ];
    const opts = (framing: "close_up" | "upper_body") => MIRROR_MOVES.filter((m) => m.framing === framing).map((m) => ({ value: m.id, label: t(`mirror.move.${m.id}` as never) }));
    return (
      <Page title={t("mirror.title")} lead={t("mirror.lead")}
        primary={<Button variant="primary" block icon={Play} onClick={() => void start()}>{t("mirror.start")}</Button>}>
        <ChoiceGroup legend={t("mirror.affected")} options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} value={affected} onChange={(v) => setAffected(v as Side)} columns={2} />
        <MirrorDemo framing={move.framing} affected={affected} />
        <Card title={t("mirror.howTitle")}>
          <ol className="steps mirror-steps" data-testid="mirror-steps">{steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <Button icon={Volume2} onClick={() => tts.speak(steps.join(" "), lang)}>{t("mirror.listen")}</Button>
        </Card>
        <ChoiceGroup legend={t("mirror.chooseHand")} options={opts("close_up")} value={moveId} onChange={setMoveId} />
        <ChoiceGroup legend={t("mirror.chooseArm")} options={opts("upper_body")} value={moveId} onChange={setMoveId} />
        <Banner tone="info">{t("mirror.safety")}</Banner>
      </Page>
    );
  }

  // ----- Result -----
  if (phase === "result" && result) {
    const own = Number.isFinite(result.ownVsHealthy) ? Math.round(Math.min(1.5, result.ownVsHealthy) * 100) : null;
    return (
      <Page title={t("mirror.resultTitle")} lead={t("mirror.resultLead", { sets: result.setsDone })}>
        <Card>
          <div className="stats" data-testid="mirror-result">
            <Stat label={t("mirror.beats")} value={`${result.beatsFollowed}/${result.beats}`} hint={t("mirror.beatsHint", { side: t(`mirror.sideWord.${healthy}` as never) })} />
            <Stat label={t("mirror.ownLabel", { side: t(`mirror.sideWord.${affected}` as never) })} value={own === null ? "–" : `${fmt.number(own)}%`}
              hint={own === null ? t("mirror.ownUnseen") : t("mirror.ownHint", { side: t(`mirror.sideWord.${healthy}` as never) })} />
          </div>
          <p className="muted">{t("mirror.fps", { fps: result.fps })}</p>
        </Card>
        <PostSessionCheck sessionId={null} onPain={(p) => void save(p >= 7 ? "painful" : p >= 4 ? "sore" : "fine")} />
        {comfort === "painful" && <Banner tone="warning">{t("mirror.painful")}</Banner>}
        {saved === true && <p className="muted">{t("mirror.saved")}</p>}
        {saved === false && <p className="muted">{t("mirror.savedLocal")}</p>}
        <Button icon={FlipHorizontal2} onClick={() => setPhase("setup")}>{t("mirror.again")}</Button>
      </Page>
    );
  }

  // ----- Live (fullscreen) -----
  const k = tick;
  const moving = k && (k.phase === "mirror" || k.phase === "own");
  const out = k ? k.beat < 0.5 : true;
  const halfProgress = k ? (k.beat % 0.5) / 0.5 : 0;
  const total = k?.phase === "own" ? effMove.ownReps : effMove.reps;
  const showLabels = k?.phase === "mirror" && seamInfo;
  return (
    <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} title={t(`mirror.move.${move.id}` as never)}
      badge={k?.phase === "own" ? t("mirror.badgeOwn") : t("mirror.badge")} onExit={() => void end(true)} exitLabel={t("mirror.stop")}
      extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}>
      <canvas ref={canvasRef} className="mirror-canvas" data-testid="mirror-canvas" data-phase={k?.phase ?? "starting"} aria-hidden="true" />
      {showLabels && (
        <>
          <span className="mirror-seamline" style={{ left: `${seamInfo.x}px` }} aria-hidden="true" />
          {(["real", "reflection"] as const).map((kind) => {
            const onLeft = kind === "real" ? seamInfo.keep === "left" : seamInfo.keep !== "left";
            return (
              <div key={kind} className={`mirror-label mirror-label-${kind}`} data-testid={`mirror-label-${kind}`}
                style={onLeft ? { right: `calc(100% - ${seamInfo.x}px + 12px)` } : { left: `${seamInfo.x + 12}px` }}>
                <strong>{t(kind === "real" ? "mirror.label.real" : "mirror.label.reflection")}</strong>
                <span>{kind === "real" ? t("mirror.label.realSub", { limb, side: sideWord(healthy) }) : t("mirror.label.reflectionSub", { limb, side: sideWord(affected) })}</span>
              </div>
            );
          })}
        </>
      )}
      <div className="mirror-hud" data-testid="mirror-hud">
        {k && (
          <p className="mirror-part" role="status" data-testid="mirror-part">
            {k.phase === "mirror" && t("mirror.part.mirror", { set: k.set + 1, sets: effMove.sets })}
            {k.phase === "rest" && t("mirror.part.rest", { s: k.restLeftSec })}
            {k.phase === "own" && t("mirror.part.own")}
          </p>
        )}
        {!k && <p className="stage-big" role="status">{t(`mirror.prepare.${effMove.framing}` as "mirror.prepare.close_up")}</p>}
        {k?.phase === "own" && !affectedSeen && <p className="stage-chip-note">{t("mirror.showAffected", { side: sideWord(affected) })}</p>}
      </div>
      {moving && (
        <div className="mirror-instruction" aria-live="off" data-testid="mirror-instruction" data-dir={out ? "out" : "back"}>
          <p className="mi-word">{t(`mirror.${out ? "out" : "back"}.${move.id}` as never)}</p>
          <div className="mi-bar" aria-hidden="true"><span style={{ width: `${Math.round(halfProgress * 100)}%` }} /></div>
          <p className="mi-sub">{k.phase === "own" ? t("mirror.doOwn", { limb, side: sideWord(affected) }) : t("mirror.doHealthy", { limb, side: sideWord(healthy) })}
            {" · "}{t("mirror.count", { n: Math.min(k.rep + 1, total), total })}</p>
        </div>
      )}
      {k?.phase === "rest" && (
        <div className="mirror-instruction" data-testid="mirror-instruction" data-dir="rest">
          <p className="mi-word">{k.restLeftSec}</p>
          <p className="mi-sub">{t("mirror.restDo", { limb })}</p>
        </div>
      )}
      <p className="mirror-fps sr-only" data-testid="mirror-fps" data-fps={fps}>{fps} fps</p>
      {k?.phase === "mirror" && (
        <div className="mirror-nudge">
          <button type="button" className="stage-chip" onClick={() => seam.current.nudge(SEAM_STEP)} aria-label={t("mirror.seamLeft")}><ChevronLeft aria-hidden="true" /></button>
          <span>{t("mirror.seamHint")}</span>
          <button type="button" className="stage-chip" onClick={() => seam.current.nudge(-SEAM_STEP)} aria-label={t("mirror.seamRight")}><ChevronRight aria-hidden="true" /></button>
        </div>
      )}
    </CameraStage>
  );
}
