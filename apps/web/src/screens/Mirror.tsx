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
import { ChevronLeft, ChevronRight, FlipHorizontal2, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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

  // The session clock starts once tracking results flow and the GPU/CPU choice has settled (a slow GPU is swapped for
  // the CPU, which can take several seconds on some laptops), so no set goes unmeasured.
  const tracking = useRef(false);
  const results = useRef(0);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  const healthy = otherSide(affected);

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
    setResult(null); setComfort(null); setSaved(null);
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
    const opts = (framing: "close_up" | "upper_body") => MIRROR_MOVES.filter((m) => m.framing === framing).map((m) => ({ value: m.id, label: t(`mirror.move.${m.id}` as never) }));
    return (
      <Page title={t("mirror.title")} lead={t("mirror.lead")}
        primary={<Button variant="primary" block icon={Play} onClick={() => void start()}>{t("mirror.start")}</Button>}>
        <Card title={t("mirror.howTitle")}>
          <ol className="steps"><li>{t("mirror.how1")}</li><li>{t("mirror.how2")}</li><li>{t("mirror.how3")}</li></ol>
        </Card>
        <ChoiceGroup legend={t("mirror.chooseHand")} options={opts("close_up")} value={moveId} onChange={setMoveId} />
        <ChoiceGroup legend={t("mirror.chooseArm")} options={opts("upper_body")} value={moveId} onChange={setMoveId} />
        <ChoiceGroup legend={t("mirror.affected")} options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} value={affected} onChange={(v) => setAffected(v as Side)} columns={2} />
        <p className="muted">{t(move.framing === "close_up" ? "mirror.framing.close_up" : "mirror.framing.upper_body")}</p>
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
        <Card title={t("mirror.feelQ")}>
          <ChoiceGroup legend={t("mirror.feelQ")} options={(["fine", "sore", "painful"] as const).map((c) => ({ value: c, label: t(`mirror.feel.${c}`) }))}
            value={comfort} onChange={(v) => void save(v as Comfort)} />
          {comfort === "painful" && <Banner tone="warning">{t("mirror.painful")}</Banner>}
          {saved === true && <p className="muted">{t("mirror.saved")}</p>}
          {saved === false && <p className="muted">{t("mirror.savedLocal")}</p>}
        </Card>
        <Button icon={FlipHorizontal2} onClick={() => setPhase("setup")}>{t("mirror.again")}</Button>
      </Page>
    );
  }

  // ----- Live (fullscreen) -----
  const k = tick;
  const ringScale = k && (k.phase === "mirror" || k.phase === "own") ? 0.55 + 0.45 * Math.sin(Math.PI * k.beat) : 0.55;
  return (
    <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} title={t(`mirror.move.${move.id}` as never)}
      badge={k?.phase === "own" ? t("mirror.badgeOwn") : t("mirror.badge")} onExit={() => void end(true)} exitLabel={t("mirror.stop")}
      extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}>
      <canvas ref={canvasRef} className="mirror-canvas" data-testid="mirror-canvas" data-phase={k?.phase ?? "starting"} aria-hidden="true" />
      <div className="mirror-hud" data-testid="mirror-hud">
        {!k && <p className="stage-big" role="status">{t("ex.loading")}</p>}
        {k?.phase === "mirror" && <p className="stage-big" role="status">{t("mirror.setRep", { set: k.set + 1, sets: effMove.sets, rep: Math.min(k.rep + 1, effMove.reps), reps: effMove.reps })}</p>}
        {k?.phase === "rest" && <p className="stage-big" role="status">{t("mirror.restLeft", { s: k.restLeftSec })}</p>}
        {k?.phase === "own" && <p className="stage-big" role="status">{t("mirror.own", { side: t(`mirror.sideWord.${affected}` as never), rep: Math.min(k.rep + 1, effMove.ownReps), reps: effMove.ownReps })}</p>}
        {(k?.phase === "mirror" || k?.phase === "own") && (
          <div className="mirror-pacer" aria-hidden="true"><span style={{ transform: `scale(${ringScale})` }}>{k.beat < 0.5 ? t(`mirror.out.${move.id}` as never) : t(`mirror.back.${move.id}` as never)}</span></div>
        )}
        {k?.phase === "own" && !affectedSeen && <p className="stage-chip-note">{t("mirror.showAffected", { side: t(`mirror.sideWord.${affected}` as never) })}</p>}
        <p className="mirror-fps" data-testid="mirror-fps" data-fps={fps}>{fps} fps</p>
      </div>
      {k?.phase !== "own" && (
        <div className="mirror-nudge">
          <button type="button" className="stage-chip" onClick={() => seam.current.nudge(SEAM_STEP)} aria-label={t("mirror.seamLeft")}><ChevronLeft aria-hidden="true" /></button>
          <span>{t("mirror.seam")}</span>
          <button type="button" className="stage-chip" onClick={() => seam.current.nudge(-SEAM_STEP)} aria-label={t("mirror.seamRight")}><ChevronRight aria-hidden="true" /></button>
        </div>
      )}
    </CameraStage>
  );
}
