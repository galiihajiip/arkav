/**
 * Action observation → imagery → execution (M6). Watch an exemplar (avatar video from the VR-AOT dataset, CC BY 4.0, or
 * a landmark figure when no video may be shown), imagine doing it with a short guided prompt, then do it in front of the
 * camera. The attempt's trajectory is compared with the exemplar's (DTW on body-relative landmarks,
 * packages/vision/src/aot.ts) and shown as encouragement: how alike the movement was, and how big compared with the
 * example. Exemplar video is flipped to match the selfie view, so it moves like a reflection of the person.
 */
import {
  AOT_POSE_IDX, aotFeatures, aotTrajectory, compareBestWindow, exemplarFrames, exemplarTrajectory,
  type AotComparison, type AotExemplarData, type Frame, type P2, type Side,
} from "@regain/vision";
import { Brain, Camera, Eye, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, usePrefs, useT } from "../app/context";
import { useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, ChoiceGroup, Loading, Page, Stat } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { SETTLED_RESULTS, useVision } from "../vision/useVision";

type Step = "pick" | "watch" | "imagine" | "do" | "result";
const IMAGINE_SEC = 12;
interface Try { cmp: AotComparison; path: number[][]; startedMs: number; endedMs: number }

/** Exemplars by id, one per side when both exist. Loaded lazily (a separate chunk, cached for offline use). */
function useLibrary() {
  const [lib, setLib] = useState<AotExemplarData[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { import("@regain/vision/aotLibrary").then((m) => setLib(m.AOT_LIBRARY)).catch(() => setFailed(true)); }, []);
  return { lib, failed };
}

export function ObserveScreen() {
  const { t, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const q = useRoute().query;
  const { lib, failed } = useLibrary();
  const [side, setSide] = useState<Side>((q.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right"));
  const [exId, setExId] = useState<string | null>(q.get("ex"));
  const [step, setStep] = useState<Step>("pick");
  const [tries, setTries] = useState<Try[]>([]);
  const [imagineLeft, setImagineLeft] = useState(IMAGINE_SEC);
  const [recLeft, setRecLeft] = useState(0);
  const [saved, setSaved] = useState<boolean | null>(null);
  const startedAt = useRef(new Date());

  const ids = useMemo(() => [...new Set((lib ?? []).map((e) => e.id))], [lib]);
  // The exemplar for the chosen side, or the other side's when only one exists (hand features ignore the side).
  const ex = useMemo(() => {
    if (!lib || !exId) return null;
    return lib.find((e) => e.id === exId && e.side === side) ?? lib.find((e) => e.id === exId) ?? null;
  }, [lib, exId, side]);
  const exTraj = useMemo(() => (ex ? exemplarTrajectory(ex) : null), [ex]);
  const exDurMs = ex ? (ex.tMs[ex.tMs.length - 1] ?? 3000) : 3000;

  // ----- camera for "do" -----
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const rec = useRef<{ rows: { tMs: number; f: number[] }[]; t0: number; until: number; on: boolean } | null>(null);
  const results = useRef(0);
  const onFrame = useCallback((f: Frame) => {
    results.current++;
    const r = rec.current;
    if (!r?.on || !ex) return;
    r.rows.push({ tMs: f.tMs, f: aotFeatures(f, side, ex.kind) });
  }, [ex, side]);
  const vision = useVision(videoRef, [ex?.kind === "hand" ? "hand" : "pose"], onFrame);
  useEffect(() => { if (camera.status === "live" && step === "do" && vision.status === "idle") void vision.start({ delegate: "GPU" }); }, [camera.status, step, vision]);

  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  const title = (id: string) => t(`aot.ex.${id}` as never);

  // Imagery countdown.
  useEffect(() => {
    if (step !== "imagine") return;
    setImagineLeft(IMAGINE_SEC);
    say(t("aot.imagineScript", { side: t(`mirror.sideWord.${side}` as never), move: ex ? title(ex.id).toLowerCase() : "" }));
    const id = setInterval(() => setImagineLeft((s) => { if (s <= 1) { clearInterval(id); setStep("do"); return 0; } return s - 1; }), 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // "Do": start the camera, count in, record for about 1.5× the exemplar's length, then compare.
  useEffect(() => {
    if (step !== "do") return;
    void enterFullscreen(stageRef.current);
    void camera.start();
    say(t("aot.doNow", { side: t(`mirror.sideWord.${side}` as never) }));
    return () => { rec.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (step !== "do") return;
    rec.current = null;
    const recMs = Math.round(Math.min(20_000, Math.max(5000, exDurMs * 1.5 + 2000)));
    results.current = 0;
    let armed = false;
    const id = setInterval(() => {
      // Count in only once tracking has settled (after the GPU/CPU choice), so a restart never falls inside the try.
      if (!armed) {
        if (results.current < SETTLED_RESULTS) return;
        armed = true;
        const t0 = performance.now() + 3000;
        rec.current = { rows: [], t0, until: t0 + recMs, on: false };
      }
      const r = rec.current, now = performance.now();
      if (!r) { clearInterval(id); return; }
      if (now < r.t0) { setRecLeft(-Math.ceil((r.t0 - now) / 1000)); return; }
      if (!r.on) { r.on = true; say(t("aot.go")); }
      setRecLeft(Math.ceil((r.until - now) / 1000));
      if (now >= r.until) { clearInterval(id); finishTry(); }
    }, 200);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function finishTry() {
    const r = rec.current;
    rec.current = null;
    vision.stop(); camera.stop(); void exitFullscreen();
    if (!r || !exTraj || !ex) { setStep("result"); return; }
    // The person may start late or repeat: compare the best-matching part of the recording (aot.ts compareBestWindow).
    const seen = aotTrajectory(r.rows.map((x) => x.f)) !== null;
    const best = compareBestWindow(exTraj, exDurMs, r.rows, ex.kind);
    const cmp: AotComparison = { similarity: best.similarity, extentRatio: best.extentRatio, distance: best.distance };
    const t0 = r.rows[0]?.tMs ?? 0;
    const path = Number.isFinite(best.startMs) ? aotTrajectory(r.rows.filter((x) => x.tMs - t0 >= best.startMs && x.tMs - t0 <= best.endMs).map((x) => x.f)) : null;
    setTries((x) => [...x, { cmp, path: path ?? [], startedMs: Math.round(r.t0), endedMs: Math.round(performance.now()) }]);
    setStep("result");
    say(seen ? (cmp.similarity > 0 ? t("aot.resultSay", { pct: Math.round(cmp.similarity * 100) }) : t("aot.noMove")) : t("aot.notSeen"));
  }

  async function save() {
    if (!ex || !tries.length) { setStep("pick"); return; }
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const endedAt = new Date(), sessionId = crypto.randomUUID();
    const best = Math.max(...tries.map((x) => x.cmp.similarity));
    await addHistory({ id: sessionId, startedAt: startedAt.current.toISOString(), endedAt: endedAt.toISOString(), exercise: ex.id, side,
      reps: tries.filter((x) => x.cmp.similarity > 0).length, partials: tries.filter((x) => x.cmp.similarity === 0).length, target: tries.length,
      synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
    if (canSync && user) {
      const t0 = tries[0]!.startedMs;
      await enqueue(user.id, { sessions: [{ id: sessionId, started_at: startedAt.current.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
        device: { delegate: vision.stats.delegate, fps: vision.stats.fps, infer_ms: vision.stats.inferMs, app_version: "web" },
        model_versions: { tasks_vision: "1.3.0", exercise: `${ex.id}@1`, aot: "dtw@1" },
        attempts: [{
          id: crypto.randomUUID(), exercise_slug: ex.id, exercise_version: 1, side, framing: ex.kind === "hand" ? "close_up" : "upper_body",
          started_at: startedAt.current.toISOString(), ended_at: endedAt.toISOString(),
          reps_completed: tries.filter((x) => x.cmp.similarity > 0).length, reps_partial: tries.filter((x) => x.cmp.similarity === 0).length,
          summary: { exemplar_side: ex.side, kind: ex.kind, best_similarity: best, source: ex.source.slice(0, 120) },
          reps: tries.map((x, i) => ({
            id: crypto.randomUUID(), idx: i, outcome: x.cmp.similarity > 0 ? "rep" as const : "partial" as const,
            started_ms: Math.max(0, x.startedMs - t0), ended_ms: Math.max(0, x.endedMs - t0),
            features: Object.fromEntries(Object.entries({ similarity: x.cmp.similarity, extent_ratio: x.cmp.extentRatio, dtw: x.cmp.distance }).filter(([, v]) => Number.isFinite(v))),
          })),
        }] }] }, sessionId).catch(() => undefined);
    }
    setSaved(canSync);
  }

  if (failed) return <Page title={t("aot.title")}><Banner tone="error">{t("aot.loadFailed")}</Banner></Page>;
  if (!lib) return <Loading label={t("common.loading")} />;

  // ----- Pick -----
  if (step === "pick" || !ex) {
    const arm = ids.filter((id) => lib.find((e) => e.id === id)!.kind === "arm"), hand = ids.filter((id) => lib.find((e) => e.id === id)!.kind === "hand");
    return (
      <Page title={t("aot.title")} lead={t("aot.lead")}
        primary={<Button variant="primary" block icon={Eye} disabled={!exId || !ids.includes(exId)} onClick={() => { startedAt.current = new Date(); setTries([]); setSaved(null); setStep("watch"); }}>{t("aot.watch")}</Button>}>
        <Card title={t("aot.howTitle")}><ol className="steps"><li>{t("aot.how1")}</li><li>{t("aot.how2")}</li><li>{t("aot.how3")}</li></ol></Card>
        <ChoiceGroup legend={t("aot.chooseArm")} options={arm.map((id) => ({ value: id, label: title(id) }))} value={exId ?? ""} onChange={setExId} />
        <ChoiceGroup legend={t("aot.chooseHand")} options={hand.map((id) => ({ value: id, label: title(id) }))} value={exId ?? ""} onChange={setExId} />
        <ChoiceGroup legend={t("aot.side")} options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} value={side} onChange={(v) => setSide(v as Side)} columns={2} />
        <p className="muted">{t("aot.sources")}</p>
      </Page>
    );
  }

  // ----- Watch -----
  if (step === "watch") {
    return (
      <Page title={title(ex.id)} lead={t("aot.watchLead", { side: t(`mirror.sideWord.${side}` as never) })}
        primary={<Button variant="primary" block icon={Brain} onClick={() => setStep("imagine")}>{t("aot.watched")}</Button>}>
        <ExemplarView ex={ex} />
        <p className="muted aot-source" data-testid="aot-source">{t("aot.source", { source: ex.source, licence: ex.licence })}</p>
        <Button onClick={() => setStep("pick")}>{t("common.back")}</Button>
      </Page>
    );
  }

  // ----- Imagine -----
  if (step === "imagine") {
    return (
      <Page title={t("aot.imagineTitle")} lead={t("aot.imagineLead")}
        primary={<Button variant="primary" block icon={Camera} onClick={() => setStep("do")}>{t("aot.ready")}</Button>}>
        <div className="aot-imagine" role="timer" aria-live="off" data-testid="aot-imagine">
          <p className="cog-big">{t("aot.imagineScript", { side: t(`mirror.sideWord.${side}` as never), move: title(ex.id).toLowerCase() })}</p>
          <p className="aot-count">{fmt.number(imagineLeft)}</p>
        </div>
      </Page>
    );
  }

  // ----- Do (fullscreen camera) -----
  if (step === "do") {
    return (
      <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} title={title(ex.id)} badge={t("aot.badge")}
        onExit={() => { if (rec.current?.on) finishTry(); else { rec.current = null; vision.stop(); camera.stop(); void exitFullscreen(); setStep("watch"); } }}
        exitLabel={recLeft > 0 ? t("aot.doneEarly") : t("common.back")}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}>
        <div className="aot-pip"><ExemplarView ex={ex} small /></div>
        <div className="mirror-hud">
          <p className="stage-big" role="status" data-testid="aot-rec" data-left={recLeft}>
            {vision.status !== "running" ? t("ex.loading") : recLeft < 0 ? t("aot.countIn", { s: -recLeft }) : recLeft > 0 ? t("aot.recording", { s: recLeft }) : t("aot.getReady")}
          </p>
        </div>
      </CameraStage>
    );
  }

  // ----- Result -----
  const last = tries[tries.length - 1];
  const pct = (x: number) => `${fmt.number(Math.round(x * 100))}%`;
  return (
    <Page title={t("aot.resultTitle")} lead={t("aot.resultLead")}>
      {last ? (
        <Card>
          <div className="stats" data-testid="aot-result" data-similarity={last.cmp.similarity} data-extent={last.cmp.extentRatio}>
            <Stat label={t("aot.alike")} value={last.cmp.similarity > 0 ? pct(last.cmp.similarity) : "–"} hint={last.cmp.similarity > 0 ? t(simWord(last.cmp.similarity)) : t("aot.noMove")} />
            <Stat label={t("aot.size")} value={pct(Math.min(1.5, last.cmp.extentRatio))} hint={t("aot.sizeHint")} />
            <Stat label={t("aot.tries")} value={fmt.number(tries.length)} />
          </div>
          {exTraj && last.path.length > 0 && <PathCompare a={exTraj} b={last.path} label={t("aot.pathLabel")} />}
          <p className="muted">{t("aot.encourage")}</p>
        </Card>
      ) : <Banner tone="warning">{t("aot.notSeen")}</Banner>}
      <div className="row-actions">
        <Button variant="primary" icon={RotateCcw} onClick={() => setStep("do")}>{t("aot.tryAgain")}</Button>
        <Button icon={Play} onClick={() => setStep("watch")}>{t("aot.watchAgain")}</Button>
        <Button onClick={() => void save()} disabled={saved !== null}>{t("aot.finish")}</Button>
      </div>
      {saved === true && <p className="muted" data-testid="aot-saved">{t("mirror.saved")}</p>}
      {saved === false && <p className="muted" data-testid="aot-saved">{t("mirror.savedLocal")}</p>}
      <Banner tone="info">{t("aot.notGrade")}</Banner>
    </Page>
  );
}

const simWord = (s: number) => (s >= 0.7 ? "aot.sim.high" : s >= 0.4 ? "aot.sim.mid" : "aot.sim.low") as "aot.sim.high";

/** The exemplar: its video when available (flipped to match the selfie view), otherwise a moving landmark figure. */
function ExemplarView({ ex, small }: { ex: AotExemplarData; small?: boolean }) {
  const { t } = useT();
  const [videoOk, setVideoOk] = useState(!!ex.video);
  const [figure, setFigure] = useState(!ex.video);
  useEffect(() => { setVideoOk(!!ex.video); setFigure(!ex.video); }, [ex]);
  return (
    <figure className={`aot-exemplar ${small ? "small" : ""}`} data-testid="aot-exemplar">
      {videoOk && !figure ? (
        <video key={ex.video} src={ex.video!} className="aot-video" muted loop autoPlay playsInline aria-label={t("aot.videoLabel")} onError={() => { setVideoOk(false); setFigure(true); }} />
      ) : <AotFigure ex={ex} />}
      {!small && ex.video && videoOk && (
        <Button onClick={() => setFigure((f) => !f)}>{figure ? t("aot.showVideo") : t("aot.showFigure")}</Button>
      )}
    </figure>
  );
}

const POSE_LINES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
const HAND_LINES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];

/** Stick figure replaying the exemplar's landmarks (mirrored like the selfie view). */
function AotFigure({ ex }: { ex: AotExemplarData }) {
  const { t } = useT();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const frames = useMemo(() => exemplarFrames(ex), [ex]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !frames.length) return;
    let raf = 0;
    const t0 = performance.now(), dur = (ex.tMs[ex.tMs.length - 1] ?? 1000) + 600;
    const css = getComputedStyle(c);
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const g = c.getContext("2d");
      if (!g) return;
      const tt = (performance.now() - t0) % dur;
      let i = ex.tMs.findIndex((x) => x > tt) - 1;
      if (i < 0) i = tt > (ex.tMs[ex.tMs.length - 1] ?? 0) ? frames.length - 1 : 0;
      const f = frames[i]!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const P = (x: number, y: number) => [W - x * W, y * H] as const; // mirrored
      g.lineCap = "round";
      g.strokeStyle = css.getPropertyValue("--aot-figure").trim() || "#2b6cb0";
      if (ex.kind === "hand") {
        const h: readonly P2[] | null = f.hands[0] ?? f.hands[1];
        if (h) {
          g.lineWidth = 6;
          for (const [a, b] of HAND_LINES) { const p = P(h[a]![0], h[a]![1]), q = P(h[b]![0], h[b]![1]); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
        }
      } else {
        g.lineWidth = 10;
        for (const [a, b] of POSE_LINES) {
          const pa = f.pose?.[a], pb = f.pose?.[b];
          if (!pa || !pb || pa.visibility < 0.3 || pb.visibility < 0.3) continue;
          g.beginPath(); g.moveTo(...P(pa.x, pa.y)); g.lineTo(...P(pb.x, pb.y)); g.stroke();
        }
        const nose = f.pose?.[AOT_POSE_IDX[0]], ls = f.pose?.[11], rs = f.pose?.[12];
        if (nose && ls && rs) { const r = Math.abs(ls.x - rs.x) * W * 0.32; g.beginPath(); g.arc(...P(nose.x, nose.y), r, 0, Math.PI * 2); g.stroke(); }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frames, ex]);
  return <canvas ref={ref} className="aot-figure" role="img" aria-label={t("aot.figureLabel")} />;
}

/** Exemplar (dashed) vs attempt (solid) as a path: the first two channels (wrist position for arm moves). */
function PathCompare({ a, b, label }: { a: number[][]; b: number[][]; label: string }) {
  const W = 320, H = 200, all = [...a, ...b];
  const xs = all.map((r) => r[0]!), ys = all.map((r) => r[1]!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (x: number) => 16 + ((x - x0) / (x1 - x0 || 1)) * (W - 32), sy = (y: number) => H - 16 - ((y - y0) / (y1 - y0 || 1)) * (H - 32);
  const d = (tr: number[][]) => tr.map((r, i) => `${i ? "L" : "M"}${sx(r[0]!).toFixed(1)},${sy(r[1]!).toFixed(1)}`).join(" ");
  return (
    <svg className="aot-path" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <path d={d(a)} className="ex" /><path d={d(b)} className="me" />
    </svg>
  );
}
