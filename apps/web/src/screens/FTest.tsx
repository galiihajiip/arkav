/**
 * M13 periodic function tests (weekly): on-screen "blocks" (60 s) and "pegs" (9, max 120 s), played with the hand tracker
 * (pinch to pick up) or by touch / mouse. App-based proxies for following change over time, never the clinical Box and
 * Block or Nine-Hole Peg tests and never compared with their norms. Results sync for the therapist's trend.
 */
import { api, unwrap } from "@regain/api-client";
import {
  BoxBlocks, FUNCTION_TESTS, handCursorPoint, PegBoard, pickHand, pinchClosed, testDue, type Cursor, type Frame, type FtState, type Side,
} from "@regain/vision";
import { Camera, Hand, Play, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAuth, usePrefs, useT } from "../app/context";
import { navigate } from "../app/router";
import { beep } from "../audio/beep";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, ChoiceGroup, Page, Stat } from "../components/ui";
import { enqueue } from "../offline/outbox";
import { SETTLED_RESULTS, useVision } from "../vision/useVision";

type TestId = "ft_blocks" | "ft_pegs";
type Engine = BoxBlocks | PegBoard;
const lastKey = (owner: string, id: string) => `regain.ft.last.${owner}.${id}`;

function Board({ kind, st, cursor }: { kind: "blocks" | "pegs"; st: FtState | null; cursor: Cursor | null }) {
  if (!st) return null;
  return (
    <>
      {kind === "blocks" && <div className="ft-wall" style={{ top: `${BoxBlocks.WALL_TOP * 100}%` }} aria-hidden="true" />}
      {st.holes?.map((h, k) => <span key={`h${k}`} className={`ft-hole${h.filled ? " filled" : ""}`} style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%` }} aria-hidden="true" />)}
      {st.items.filter((it) => kind === "pegs" || !it.done).map((it) => (
        <span key={it.id} className={`ft-item ft-${kind}${st.holding === it.id ? " held" : ""}${it.done ? " done" : ""}`}
          style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%` }} aria-hidden="true" />
      ))}
      {cursor && <span className={`ft-cursor${cursor.grip ? " grip" : ""}`} style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }} aria-hidden="true" />}
    </>
  );
}

export function FunctionTestScreen() {
  const { t, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const owner = user?.id ?? "guest";
  const [testId, setTestId] = useState<TestId>("ft_blocks");
  const [input, setInput] = useState<"hand" | "touch">("touch");
  const [side, setSide] = useState<Side>(patient?.profile.affected_side === "left" ? "left" : "right");
  const [phase, setPhase] = useState<"setup" | "run" | "done">("setup");
  const [st, setSt] = useState<FtState | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [result, setResult] = useState<Record<string, number> | null>(null);
  const [saved, setSaved] = useState<"queued" | "local_only" | null>(null);
  const engine = useRef<Engine | null>(null);
  const grip = useRef(false);
  const results = useRef(0);
  const startedAt = useRef(new Date());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const kind = FUNCTION_TESTS.find((x) => x.id === testId)!.kind;
  // The tested hand's side of the screen (selfie view): blocks move from that side to the other.
  const from: "left" | "right" = side;
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });

  const step = useCallback((c: Cursor | null) => {
    const e = engine.current;
    if (!e) return;
    const s = e.push(c, performance.now());
    if (s.event === "moved" || s.event === "placed") beep(780, 70);
    setSt(s);
    if (s.finished) void finish();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFrame = useCallback((f: Frame) => {
    if (++results.current < SETTLED_RESULTS || phase !== "run") return;
    const h = pickHand(f, side);
    grip.current = pinchClosed(h, grip.current);
    const c = h ? { ...handCursorPoint(h), grip: grip.current } : null;
    setCursor(c);
    step(c);
  }, [phase, side, step]);
  const vision = useVision(videoRef, ["hand"], onFrame);
  useEffect(() => { if (input === "hand" && camera.status === "live" && phase === "run" && vision.status === "idle") void vision.start({ delegate: "GPU" }); }, [input, camera.status, phase, vision]);
  // The clock runs even when nothing moves (touch mode, or the hand out of view).
  useEffect(() => {
    if (phase !== "run") return;
    const h = setInterval(() => step(input === "touch" ? (grip.current ? cursor : null) : null), 250);
    return () => clearInterval(h);
  }, [phase, input, step, cursor]);

  async function start() {
    engine.current = kind === "blocks" ? new BoxBlocks({ from, seed: Date.now() % 1000 }) : new PegBoard({ from });
    results.current = 0; grip.current = false; startedAt.current = new Date();
    setResult(null); setSaved(null); setCursor(null);
    flushSync(() => setPhase("run"));
    setSt(engine.current.push(null, performance.now()));
    if (input === "hand") { void enterFullscreen(stageRef.current, "landscape"); await camera.start(); }
  }

  const finishing = useRef(false);
  async function finish() {
    if (finishing.current || !engine.current) return;
    finishing.current = true;
    const e = engine.current;
    engine.current = null;
    if (input === "hand") { vision.stop(); camera.stop(); void exitFullscreen(); }
    const r = e instanceof BoxBlocks ? (() => { const x = e.result(); return { blocks: x.blocks, per_minute: x.perMinute }; })()
      : (() => { const x = e.result(); return { placed: x.placed, ...(Number.isFinite(x.timeMs) ? { time_ms: Math.round(x.timeMs) } : {}), complete: x.complete ? 1 : 0 }; })();
    setResult(r); setPhase("done"); finishing.current = false;
    localStorage.setItem(lastKey(owner, testId), new Date().toISOString());
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    if (canSync && user) {
      const t0 = startedAt.current, t1 = new Date(), id = crypto.randomUUID(), def = FUNCTION_TESTS.find((x) => x.id === testId)!;
      await enqueue(user.id, { sessions: [{ id, started_at: t0.toISOString(), ended_at: t1.toISOString(), client_updated_at: t1.toISOString(),
        device: { app_version: "web" }, model_versions: { tasks_vision: "1.3.0", exercise: `${def.id}@${def.version}` },
        attempts: [{ id: crypto.randomUUID(), exercise_slug: def.id, exercise_version: def.version, side, framing: input === "hand" ? "close_up" : null,
          started_at: t0.toISOString(), ended_at: t1.toISOString(), reps_completed: 1, reps_partial: 0, reps_aborted: 0, summary: { input },
          reps: [{ id: crypto.randomUUID(), idx: 0, outcome: "rep", started_ms: 0, ended_ms: Math.max(0, +t1 - +t0), features: r }] }] }] }, id).catch(() => undefined);
    }
    setSaved(canSync ? "queued" : "local_only");
  }

  function pointer(e: React.PointerEvent<HTMLDivElement>, down?: boolean) {
    if (input !== "touch" || phase !== "run") return;
    const r = boardRef.current!.getBoundingClientRect();
    if (down !== undefined) grip.current = down;
    if (down) (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const c = { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)), grip: grip.current };
    setCursor(c); step(c);
  }

  const last = localStorage.getItem(lastKey(owner, testId));
  if (phase === "setup") {
    return (
      <Page title={t("ft.title")} lead={t("ft.lead")}
        primary={<Button variant="primary" block icon={Play} onClick={() => void start()}>{t("ft.start")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("common.back")}</Button>}>
        <Banner tone={testDue(last) ? "info" : "ok"}>{testDue(last) ? t("ft.due") : t("ft.notDue", { date: fmt.date(last!) })}</Banner>
        <ChoiceGroup legend={t("ft.choose")} value={testId} onChange={setTestId} options={[
          { value: "ft_blocks", label: t("ft.blocks"), description: t("ft.blocksDesc") },
          { value: "ft_pegs", label: t("ft.pegs"), description: t("ft.pegsDesc") },
        ]} />
        <ChoiceGroup legend={t("ft.input")} value={input} onChange={setInput} options={[
          { value: "touch", label: t("ft.touch"), description: t("ft.touchDesc") },
          { value: "hand", label: t("ft.hand"), description: t("ft.handDesc") },
        ]} />
        <ChoiceGroup legend={t("ex.side")} value={side} onChange={setSide} options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
        <Banner tone="warning" title={t("ft.proxyTitle")}>{t("ft.proxy")}</Banner>
      </Page>
    );
  }
  if (phase === "done" && result) {
    return (
      <Page title={t("ft.doneTitle")} primary={<Button variant="primary" block icon={Play} onClick={() => setPhase("setup")}>{t("ex.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        {saved === "queued" && <Banner tone="ok" live>{t("ex.savedQueued")}</Banner>}
        {saved === "local_only" && <Banner tone="info" live>{t(user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>}
        <Card title={t("sum.title")}>
          <div className="stats" data-testid="ft-result" data-value={kind === "blocks" ? result.blocks : result.placed}>
            {kind === "blocks" ? <Stat label={t("ft.blocksMoved")} value={fmt.number(result.blocks!)} hint={t("ft.inSeconds", { s: 60 })} />
              : <><Stat label={t("ft.pegsPlaced")} value={`${result.placed} / 9`} />
                {result.time_ms !== undefined && <Stat label={t("ft.time")} value={t("sum.seconds", { s: fmt.number(result.time_ms / 1000, 1) })} />}</>}
          </div>
          <p className="muted">{t("ft.compareSelf")}</p>
        </Card>
      </Page>
    );
  }
  const left = st ? Math.ceil(st.leftMs / 1000) : 0;
  const board = (
    <div ref={boardRef} className={`ft-board ft-board-${kind}${input === "hand" ? " ft-on-stage" : ""}`} data-testid="ft-board" data-count={st?.count ?? 0}
      onPointerDown={(e) => pointer(e, true)} onPointerMove={(e) => pointer(e)} onPointerUp={(e) => pointer(e, false)} onPointerCancel={(e) => pointer(e, false)}
      role="application" aria-label={t(kind === "blocks" ? "ft.blocksAria" : "ft.pegsAria")}>
      <Board kind={kind} st={st} cursor={input === "hand" ? cursor : null} />
      <div className="ft-hud" aria-live="polite"><Timer aria-hidden="true" className="inline-icon" /> {kind === "blocks" ? t("ft.leftS", { s: left }) : t("ft.elapsedS", { s: Math.floor((st?.elapsedMs ?? 0) / 1000) })} · {kind === "blocks" ? t("ft.countBlocks", { n: st?.count ?? 0 }) : t("ft.countPegs", { n: st?.count ?? 0 })}</div>
    </div>
  );
  if (input === "hand") {
    return (
      <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} title={t(kind === "blocks" ? "ft.blocks" : "ft.pegs")} onExit={() => void finish()} exitLabel={t("ex.stop")}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}>
        {board}
        <p className="stage-cue ft-stage-cue"><Hand aria-hidden="true" className="inline-icon" /> {t("ft.handHow")}</p>
      </CameraStage>
    );
  }
  return (
    <Page title={t(kind === "blocks" ? "ft.blocks" : "ft.pegs")} lead={t(kind === "blocks" ? "ft.blocksHow" : "ft.pegsHow")}
      primary={<Button block onClick={() => void finish()}>{t("ft.finish")}</Button>}>
      {board}
      <p className="muted"><Camera aria-hidden="true" className="inline-icon" /> {t("ft.touchNote")}</p>
    </Page>
  );
}

/** Therapist: the trend of the weekly function tests (app-based proxies). */
export function FunctionTrendCard({ patientId }: { patientId: string }) {
  const { t, fmt } = useT();
  const [rows, setRows] = useState<{ id: string; at: string; value: number; extra: string }[] | null>(null);
  useEffect(() => {
    Promise.all((["ft_blocks", "ft_pegs"] as const).map((ex) =>
      api.GET("/api/v1/patients/{patient_id}/reps", { params: { path: { patient_id: patientId }, query: { exercise_slug: ex, limit: 52 } } }).then(unwrap)))
      .then(([b, p]) => setRows([
        ...b!.map((r) => ({ id: "ft_blocks", at: r.session_started_at, value: Number(r.features.blocks ?? NaN), extra: "" })),
        ...p!.map((r) => ({ id: "ft_pegs", at: r.session_started_at, value: Number(r.features.placed ?? NaN), extra: r.features.time_ms != null ? ` · ${fmt.number(Number(r.features.time_ms) / 1000, 1)} s` : "" })),
      ])).catch(() => setRows([]));
  }, [patientId, fmt]);
  if (!rows) return null;
  return (
    <Card title={t("ft.trendTitle")}>
      {rows.length === 0 ? <p className="muted">{t("ft.trendNone")}</p> : (["ft_blocks", "ft_pegs"] as const).map((id) => {
        const rs = rows.filter((r) => r.id === id).sort((a, b) => a.at.localeCompare(b.at));
        if (!rs.length) return null;
        const max = Math.max(1, ...rs.map((r) => r.value).filter(Number.isFinite));
        return (
          <div key={id} className="ft-trend" data-testid={`trend-${id}`}>
            <p><strong>{t(id === "ft_blocks" ? "ft.blocks" : "ft.pegs")}</strong></p>
            <svg viewBox={`0 0 ${Math.max(2, rs.length) * 20} 40`} className="ft-spark" role="img" aria-label={t("ft.trendAria", { values: rs.map((r) => r.value).join(", ") })}>
              <polyline fill="none" stroke="currentColor" strokeWidth="3" points={rs.map((r, i) => `${i * 20 + 10},${38 - (r.value / max) * 34}`).join(" ")} />
            </svg>
            <ul className="list">{rs.slice(-4).reverse().map((r, i) => <li key={i} className="list-item"><span className="list-main">{fmt.date(r.at)}</span><span>{r.value}{r.extra}</span></li>)}</ul>
          </div>
        );
      })}
      <p className="muted">{t("ft.proxy")}</p>
    </Card>
  );
}
