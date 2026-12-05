/**
 * Session detail for the therapist (and linked caregiver, read-only): per-attempt, per-rep numbers (ROM, hold,
 * smoothness, tremor, healthy-hand match, touched finger, personal-model score), rep labels for M11 training
 * (therapist only, server-enforced), and a replay of the recorded hand landmarks.
 */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { exerciseById } from "@regain/vision";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth, useT } from "../app/context";
import { href } from "../app/router";
import { Banner, Button, Card, LinkButton, Loading, Page } from "../components/ui";
import { exerciseTitle } from "./Home";

type Detail = Schemas["SessionDetail"];
type Rep = Schemas["RepOut"];
const HAND_EDGES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export function SessionDetailScreen({ id }: { id: string }) {
  const { t, tAny, fmt, lang } = useT();
  const { user } = useAuth();
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canLabel = user?.role === "therapist" && user.verified;
  useEffect(() => {
    api.GET("/api/v1/sessions/{session_id}", { params: { path: { session_id: id } } }).then(unwrap).then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"));
  }, [id]);
  if (err) return <Page title={t("session.title")}><Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner></Page>;
  if (!data) return <Loading label={t("common.loading")} />;

  async function label(rep: Rep, value: Schemas["RepLabel"] | null) {
    try {
      const out = unwrap(await api.PUT("/api/v1/reps/{rep_id}/label", { params: { path: { rep_id: rep.id } }, body: { label: value } }));
      setData((d) => d && { ...d, attempts: d.attempts.map((a) => ({ ...a, reps: a.reps.map((r) => (r.id === out.id ? out : r)) })) });
    } catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  const num = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : fmt.number(v, d));

  return (
    <Page title={t("session.title")} lead={fmt.dateTime(data.started_at)}
      secondary={<LinkButton block href={href("patient", { id: data.patient_id })}>{t("common.back")}</LinkButton>}>
      {data.attempts.map((a) => {
        const def = exerciseById(a.exercise_slug);
        const s = a.summary as Record<string, number>;
        const sx = a.summary as Record<string, string | number>;
        const sideText = a.side === "left" ? t("side.left") : a.side === "right" ? t("side.right") : t("session.sideNone");
        // Modules without the movement columns (speech, cognition, mirror, action observation): one column per measure.
        const keys = def ? [] : [...new Set(a.reps.flatMap((r) => Object.keys(r.features ?? {})))].slice(0, 14);
        return (
          <Card key={a.id} title={`${exerciseTitle(a.exercise_slug, lang, t as never)} · ${sideText}`}>
            <p>{t("session.counts", { reps: a.reps_completed ?? 0, partial: a.reps_partial ?? 0 })}
              {Number.isFinite(s.match_mean) ? ` · ${t("session.match", { pct: fmt.percent(s.match_mean!) })}` : ""}
              {Number.isFinite(s.tap_rate) ? ` · ${t("session.tapRate", { rate: fmt.number(s.tap_rate!, 1), cv: fmt.number(s.tap_cv ?? NaN, 2) })}` : ""}
              {Number.isFinite(s.level_end) ? ` · ${t("session.level", { from: s.level_start ?? "", to: s.level_end! })}` : ""}
              {sx.side_flag === "left" || sx.side_flag === "right" ? ` · ${t(sx.side_flag === "left" ? "session.sideFlag.left" : "session.sideFlag.right", { l: fmt.percent(Number(sx.left_miss_rate)), r: fmt.percent(Number(sx.right_miss_rate)) })}` : ""}
              {typeof sx.comfort === "string" ? ` · ${t("session.comfort", { c: t(`mirror.feel.${sx.comfort === "painful" ? "painful" : sx.comfort === "sore" ? "sore" : "fine"}`) })}` : ""}
              {Number.isFinite(s.best_similarity) ? ` · ${t("session.bestSim", { pct: fmt.percent(s.best_similarity!) })}` : ""}</p>
            {a.has_trace && <Replay attemptId={a.id} />}
            {!def && keys.length > 0 && (
              <div className="table-wrap" tabIndex={0} role="region" aria-label={t("session.repsTable")}>
                <table className="table" data-testid="features-table">
                  <thead><tr><th scope="col">#</th><th scope="col">{t("session.col.outcome")}</th>{keys.map((k) => <th key={k} scope="col">{tAny(`feat.${k}`, "session.col.value")}</th>)}</tr></thead>
                  <tbody>
                    {a.reps.map((r) => {
                      const f = (r.features ?? {}) as Record<string, number | null>;
                      return (
                        <tr key={r.id}>
                          <td>{r.idx + 1}</td>
                          <td>{t(`session.outcome.${r.outcome === "rep" ? "rep" : r.outcome === "partial" ? "partial" : "aborted"}`)}</td>
                          {keys.map((k) => <td key={k}>{num(f[k])}</td>)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {def && <div className="table-wrap" tabIndex={0} role="region" aria-label={t("session.repsTable")}>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">#</th><th scope="col">{t("session.col.outcome")}</th><th scope="col">ROM</th>
                    <th scope="col">{t("session.col.hold")}</th><th scope="col">LDLJ</th><th scope="col">{t("session.col.tremor")}</th>
                    <th scope="col">{t("session.col.match")}</th><th scope="col">{t("session.col.score")}</th><th scope="col">{t("session.col.label")}</th>
                  </tr>
                </thead>
                <tbody>
                  {a.reps.map((r) => {
                    const f = (r.features ?? {}) as Record<string, number | null>;
                    return (
                      <tr key={r.id}>
                        <td>{r.idx + 1}</td>
                        <td>{t(`session.outcome.${r.outcome === "rep" ? "rep" : r.outcome === "partial" ? "partial" : "aborted"}`)}</td>
                        <td>{num(f.rom)}</td>
                        <td>{f.hold_ms != null ? t("sum.seconds", { s: fmt.number(f.hold_ms / 1000, 1) }) : "—"}</td>
                        <td>{num(f.ldlj, 1)}</td>
                        <td>{num(f.tremor, 3)}</td>
                        <td>{f.match != null ? fmt.percent(f.match) : f.touched_finger != null ? t(`finger.${["", "index", "middle", "ring", "pinky"][f.touched_finger]}` as "finger.index") : "—"}</td>
                        <td>{r.personal_score != null ? fmt.percent(r.personal_score) : "—"}</td>
                        <td>
                          {canLabel ? (
                            <select className="input input-compact" aria-label={t("session.labelFor", { n: r.idx + 1 })} value={r.label ?? ""}
                              onChange={(e) => void label(r, (e.target.value || null) as Schemas["RepLabel"] | null)}>
                              <option value="">—</option>
                              <option value="complete">{t("label.complete")}</option>
                              <option value="incomplete">{t("label.incomplete")}</option>
                              <option value="compensation">{t("label.compensation")}</option>
                            </select>
                          ) : r.label ? t(`label.${r.label}`) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>}
          </Card>
        );
      })}
      <p className="muted">{t("session.note")}</p>
    </Page>
  );
}

/** Replay of the recorded hand landmarks (10 fps), drawn mirrored like the patient saw it. */
function Replay({ attemptId }: { attemptId: string }) {
  const { t } = useT();
  const [trace, setTrace] = useState<Schemas["TraceOut"] | null>(null);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    api.GET("/api/v1/attempts/{attempt_id}/trace", { params: { path: { attempt_id: attemptId } } }).then(unwrap).then(setTrace).catch(() => setTrace(null));
  }, [attemptId]);
  useEffect(() => {
    if (!playing || !trace) return;
    const h = setInterval(() => setI((x) => (x + 1 >= trace.frames.length ? (setPlaying(false), x) : x + 1)), 1000 / trace.fps);
    return () => clearInterval(h);
  }, [playing, trace]);
  useEffect(() => {
    const c = canvas.current, fr = trace?.frames[i];
    if (!c || !fr) return;
    const ctx = c.getContext("2d")!;
    const W = (c.width = c.clientWidth * devicePixelRatio), H = (c.height = c.clientHeight * devicePixelRatio);
    ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H);
    if (fr.length < 43) return;
    const P = (k: number) => [W - (fr[1 + 2 * k]! / 1000) * W, (fr[2 + 2 * k]! / 1000) * H] as const;
    ctx.strokeStyle = "#6fd1b5"; ctx.lineWidth = 4 * devicePixelRatio; ctx.lineCap = "round";
    for (const [a, b] of HAND_EDGES) { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }
  }, [trace, i]);
  if (!trace) return null;
  return (
    <div className="replay">
      <canvas ref={canvas} className="replay-canvas" role="img" aria-label={t("session.replay")} />
      <div className="actions-inline">
        <Button icon={playing ? Pause : Play} onClick={() => { if (i >= trace.frames.length - 1) setI(0); setPlaying(!playing); }}>
          {t(playing ? "session.pause" : "session.play")}
        </Button>
        <label className="replay-slider">
          <span className="sr-only">{t("session.position")}</span>
          <input type="range" min={0} max={trace.frames.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} />
        </label>
        <span className="muted">{(trace.frames[i]![0]! / 1000).toFixed(1)} s</span>
      </div>
    </div>
  );
}
