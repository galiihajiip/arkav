/**
 * M11 for the therapist (ADR-0016):
 * - PersonalModelsCard (patient page): per exercise and side, the latest personal model, how it did on the patient's own
 *   labelled repetitions, whether recent practice has drifted from what it was trained on, and buttons to calibrate in
 *   person, train a new version, or review the repetitions the model declined to score;
 * - ReviewScreen (#/tinjau/:id): the active-learning queue. Unlabelled repetitions the model was least sure about come
 *   first; each shows a replay of that repetition and why the model judged it so (nearest labelled repetitions, the
 *   features that mattered). Labels go straight into the next training.
 */
import { api, ApiError, unwrap } from "@regain/api-client";
import {
  EXERCISES, explain, exerciseById, PersonalModel, repVector, reviewOrder, type PersonalModelJSON, type RepLabel, type Side,
  type TrainMetrics,
} from "@regain/vision";
import { Brain, Eye, ListChecks, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useT } from "../app/context";
import { href } from "../app/router";
import { Replay } from "../components/Replay";
import { Banner, Button, Card, ChoiceGroup, LinkButton, Loading, Page } from "../components/ui";
import { driftOf, listModels, listReps, trainAndSave, type Caution, type RepRow, type StoredModel } from "../personal/models";
import { exerciseTitle } from "./Home";

const key = (ex: string, side: string) => `${ex}|${side}`;
const hasCf = (r: RepRow) => repVector(r.features).some(Number.isFinite);

function useModelData(patientId: string) {
  const [data, setData] = useState<{ models: StoredModel[]; reps: RepRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = () => {
    Promise.all([listModels(patientId), listReps(patientId, { limit: 500 })])
      .then(([models, reps]) => { setData({ models, reps }); setError(null); })
      .catch((e) => setError(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"));
  };
  useEffect(reload, [patientId]);
  return { data, error, reload };
}

export function PersonalModelsCard({ patientId }: { patientId: string }) {
  const { t, tAny, fmt, lang } = useT();
  const { data, error, reload } = useModelData(patientId);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ k: string; tone: "ok" | "error" | "info"; text: string } | null>(null);
  const [caution, setCaution] = useState<Caution>("normal");
  const [calEx, setCalEx] = useState("open_hand");
  const [calSide, setCalSide] = useState<Side>("right");
  const groups = useMemo(() => {
    if (!data) return [];
    const g = new Map<string, { ex: string; side: Side; model: StoredModel | null; labelled: number; reps: RepRow[] }>();
    const get = (ex: string, side: Side) => {
      const k = key(ex, side);
      if (!g.has(k)) g.set(k, { ex, side, model: null, labelled: 0, reps: [] });
      return g.get(k)!;
    };
    for (const m of data.models) get(m.exercise_slug, m.side as Side).model = m;
    for (const r of data.reps) {
      if (!hasCf(r)) continue;
      const x = get(r.exercise_slug, r.side as Side);
      x.reps.push(r);
      if (r.label) x.labelled++;
    }
    return [...g.values()].sort((a, b) => a.ex.localeCompare(b.ex));
  }, [data]);
  if (error) return <Card title={t("pm.title")}><Banner tone="error">{tAny(error, "errors.unexpected_response")}</Banner></Card>;
  if (!data) return <Card title={t("pm.title")}><Loading label={t("common.loading")} /></Card>;
  const queue = data.reps.filter((r) => r.abstained && !r.label).length;

  async function train(ex: string, side: Side) {
    setBusy(key(ex, side)); setMsg(null);
    try {
      const r = await trainAndSave(patientId, ex, side, caution);
      setMsg({ k: key(ex, side), tone: "ok", text: t("pm.saved", { v: r.version }) + " " + savedBody(r.metrics) });
      reload();
    } catch (e) {
      setMsg({ k: key(ex, side), tone: /need at least/.test(String(e)) ? "info" : "error", text: t(/need at least/.test(String(e)) ? "pm.needMore" : "pm.trainFailed", { n: 0 }) });
    } finally { setBusy(null); }
  }
  const savedBody = (m: TrainMetrics) => t("pm.savedBody", {
    n: m.n, acc: m.loo_accuracy === null ? "—" : fmt.percent(m.loo_accuracy), abst: m.loo_abstain_rate === null ? "—" : fmt.percent(m.loo_abstain_rate),
  });

  return (
    <Card title={t("pm.title")} actions={<LinkButton icon={ListChecks} href={href("review", { id: patientId })}>{t("pm.reviewOpen", { n: queue })}</LinkButton>}>
      <p className="muted">{t("pm.intro")}</p>
      {groups.length === 0 && <p>{t("pm.none")}</p>}
      <ul className="list" data-testid="pm-list">
        {groups.map((g) => {
          const m = g.model, met = (m?.metrics ?? {}) as Partial<TrainMetrics>;
          const d = m ? driftOf(m, g.reps.filter((r) => !r.label)) : null;
          const k = key(g.ex, g.side);
          return (
            <li key={k} className="list-item pm-item" data-testid={`pm-${g.ex}-${g.side}`}>
              <span className="list-main">
                <strong>{exerciseTitle(g.ex, lang, t as never)} · {t(`side.${g.side}`)}</strong><br />
                {m ? t("pm.modelLine", { v: m.version, n: m.n_reps, acc: met.loo_accuracy == null ? "—" : fmt.percent(met.loo_accuracy),
                  abst: met.loo_abstain_rate == null ? "—" : fmt.percent(met.loo_abstain_rate) }) : t("pm.noModel")}
                {" · "}{t("pm.labelledCount", { n: g.labelled })}
                {m && met.prior ? <><br /><span className="muted">{t("pm.withPrior", { pct: fmt.percent(met.alpha ?? 1) })}</span></> : null}
                {d && d.status !== "too_few" && (
                  <><br /><span className={d.status === "shifted" ? "pm-drift" : "muted"} data-testid="drift" data-status={d.status}>
                    {d.status === "shifted" ? t(`pm.drift.${d.direction}`) : t("pm.drift.stable")}</span></>
                )}
                {msg?.k === k && <Banner tone={msg.tone} live>{msg.text}</Banner>}
              </span>
              <span className="actions-inline">
                <Button icon={RefreshCw} disabled={busy !== null || g.labelled < 4} onClick={() => void train(g.ex, g.side)}>
                  {busy === k ? t("pm.training") : t(m ? "pm.retrain" : "pm.train")}
                </Button>
                <LinkButton icon={Brain} href={href("exercise", {}, { ex: g.ex, side: g.side, calibrate: "1", patient: patientId, caution })}>{t("pm.calibrate")}</LinkButton>
              </span>
            </li>
          );
        })}
      </ul>
      <ChoiceGroup legend={t("pm.caution")} hint={t("pm.cautionHint")} value={caution} onChange={setCaution} options={[
        { value: "normal", label: t("pm.caution.normal") }, { value: "careful", label: t("pm.caution.careful") },
      ]} />
      <div className="pm-new">
        <label className="field">
          <span className="field-label">{t("pm.newCal")}</span>
          <select className="input" value={calEx} onChange={(e) => setCalEx(e.target.value)}>
            {EXERCISES.filter((e) => e.module !== "adl").map((e) => <option key={e.id} value={e.id}>{e.title[lang]}</option>)}
          </select>
        </label>
        <ChoiceGroup legend={t("ex.side")} value={calSide} onChange={setCalSide}
          options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
        <LinkButton variant="primary" icon={Brain} href={href("exercise", {}, { ex: calEx, side: calSide, calibrate: "1", patient: patientId, caution })}>
          {t("pm.calibrate")}
        </LinkButton>
      </div>
      <p className="muted">{t("pm.note")}</p>
    </Card>
  );
}

export function ReviewScreen({ id }: { id: string }) {
  const { t, tAny, fmt, lang } = useT();
  const { data, error, reload } = useModelData(id);
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [trained, setTrained] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (error) return <Page title={t("pm.reviewTitle")}><Banner tone="error">{tAny(error, "errors.unexpected_response")}</Banner></Page>;
  if (!data) return <Loading label={t("common.loading")} />;
  const models = new Map(data.models.map((m) => [key(m.exercise_slug, m.side), m.model as unknown as PersonalModelJSON]));
  const queue = reviewOrder(data.reps.filter(hasCf).filter((r) => !done.has(r.id))
    .map((r) => ({ ...r, pComplete: r.personal_score, labelled: Boolean(r.label) }))).slice(0, 20);
  const touched = [...new Set(data.reps.filter((r) => done.has(r.id)).map((r) => key(r.exercise_slug, r.side)))];

  async function label(r: RepRow, l: RepLabel) {
    try {
      unwrap(await api.PUT("/api/v1/reps/{rep_id}/label", { params: { path: { rep_id: r.id } }, body: { label: l } }));
      setDone((s) => new Set(s).add(r.id)); setOpen(null);
    } catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  async function retrain() {
    setBusy(true); setErr(null);
    try {
      const out: string[] = [];
      for (const k of touched) {
        const [ex, side] = k.split("|") as [string, Side];
        try { const r = await trainAndSave(id, ex, side); out.push(`${exerciseTitle(ex, lang, t as never)}: ${t("pm.saved", { v: r.version })}`); }
        catch (e) { out.push(`${exerciseTitle(ex, lang, t as never)}: ${t(/need at least/.test(String(e)) ? "pm.needMore" : "pm.trainFailed", { n: 0 })}`); }
      }
      setTrained(out.join(" · ")); setDone(new Set()); reload();
    } finally { setBusy(false); }
  }

  return (
    <Page title={t("pm.reviewTitle")} lead={t("pm.reviewLead")}
      secondary={<LinkButton block href={href("patient", { id })}>{t("common.back")}</LinkButton>}>
      {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
      {trained && <Banner tone="ok" live>{trained}</Banner>}
      {touched.length > 0 && (
        <Button variant="primary" block icon={RefreshCw} disabled={busy} onClick={() => void retrain()}>
          {busy ? t("pm.training") : t("pm.retrainAfter", { n: done.size })}
        </Button>
      )}
      {queue.length === 0 && <p data-testid="review-empty">{t("pm.reviewEmpty")}</p>}
      <ul className="list" data-testid="review-list">
        {queue.map((r) => {
          const m = models.get(key(r.exercise_slug, r.side));
          const x = repVector(r.features);
          const why = m ? explain(m, x) : null;
          const verdict = m ? PersonalModel.fromJSON(m).verdict(x) : null;
          const def = exerciseById(r.exercise_slug);
          return (
            <li key={r.id} className="list-item review-item" data-testid="review-item">
              <span className="list-main">
                <strong>{def ? def.title[lang] : r.exercise_slug} · {t(r.side === "left" ? "side.left" : "side.right")} · #{r.idx + 1}</strong>{" "}
                <span className="muted">{fmt.dateTime(r.session_started_at)}</span><br />
                {r.abstained ? t(verdict?.kind === "abstain" && verdict.reason === "unfamiliar" ? "pm.why.unfamiliar" : "pm.why.uncertain", { pct: fmt.percent(r.personal_score ?? 0.5) })
                  : r.personal_score != null ? t("pm.why.scored", { pct: fmt.percent(r.personal_score) }) : t("pm.why.noModel")}
                {why && (
                  <span className="pm-why">
                    <br />{t("pm.why.nearest", { list: why.nearest.map((n) => t(n.y === 1 ? "label.complete" : "pm.notComplete")).join(", ") })}
                    <br />{t("pm.why.features", { list: why.top.map((c) => `${tAny(`pmfeat.${c.feature}`, "session.col.value")} ${c.contribution > 0 ? "↑" : "↓"}`).join(", ") })}
                  </span>
                )}
              </span>
              <span className="actions-inline review-actions">
                {r.has_trace && <Button icon={Eye} onClick={() => setOpen(open === r.id ? null : r.id)}>{t(open === r.id ? "pm.hide" : "pm.watch")}</Button>}
                <Button variant="primary" onClick={() => void label(r, "complete")}>{t("label.complete")}</Button>
                <Button onClick={() => void label(r, "incomplete")}>{t("label.incomplete")}</Button>
                <Button onClick={() => void label(r, "compensation")}>{t("label.compensation")}</Button>
              </span>
              {open === r.id && <Replay attemptId={r.attempt_id} segment={{ startMs: r.started_ms, endMs: r.ended_ms }} />}
            </li>
          );
        })}
      </ul>
      <p className="muted">{t("pm.note")}</p>
    </Page>
  );
}
