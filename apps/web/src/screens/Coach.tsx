/**
 * M7 coach on the web (ADR-0017):
 * - CoachCard (patient Home): today's encouraging line (server; a local line offline) and "Ask the coach";
 * - AskScreen (#/tanya): education questions with a permanent emergency panel; answers show their in-app source, an
 *   "AI" badge when an LLM worded them, and the "sudden symptoms → 119" line; emergencies get a call button;
 * - WeeklySummaryCard (family/therapist), PlanLogCard (therapist: every adjustment and its rule), DigestCard (session).
 * Plain-language reasons come from the server's decision (reason key + numbers) and are rendered here in ID/EN.
 */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { MessageCircleQuestion, Mic, Phone, Send, Sparkles } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth, useT } from "../app/context";
import { href, useRoute } from "../app/router";
import { listen, voiceSupported } from "../audio/voice";
import { Banner, Button, Card, LinkButton, Page, TextField } from "../components/ui";
import { exerciseTitle } from "./Home";

type Reply = Schemas["CoachReplyOut"];
export type PlanItem = Schemas["PlanItemOut"];

/** The sentence explaining a plan decision, in the user's language. */
export function useReason() {
  const { tAny } = useT();
  return (reason: string, params: Record<string, unknown>) =>
    tAny(`coach.reason.${reason}`, "coach.reason.steady", Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])));
}

export function CoachCard({ patientId }: { patientId: string }) {
  const { t, lang } = useT();
  const [m, setM] = useState<Reply | null>(null);
  useEffect(() => {
    api.GET("/api/v1/patients/{patient_id}/coach/motivation", { params: { path: { patient_id: patientId }, query: { lang } } })
      .then(unwrap).then(setM).catch(() => setM(null));
  }, [patientId, lang]);
  return (
    <Card title={t("coach.title")} tone="soft" actions={<LinkButton icon={MessageCircleQuestion} href={href("ask")}>{t("coach.askOpen")}</LinkButton>}>
      <p data-testid="coach-motivation">{m?.text ?? t("coach.offlineMotivation")}</p>
      {m?.ai && <p className="muted"><Sparkles aria-hidden="true" className="inline-icon" /> {t("coach.aiBadge")}</p>}
    </Card>
  );
}

export function AskScreen() {
  const { t, lang } = useT();
  const { user } = useAuth();
  const query = useRoute().query;
  // A patient asks for themself; a family member or therapist opens it from the patient's page (?patient=).
  const pid = user?.role === "patient" ? user.id : query.get("patient");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function ask(question: string) {
    if (!pid || question.trim().length < 2) return;
    setBusy(true); setErr(null); setReply(null);
    try {
      setReply(unwrap(await api.POST("/api/v1/patients/{patient_id}/coach/ask", { params: { path: { patient_id: pid } }, body: { question, lang } })));
    } catch (e) {
      setErr(!navigator.onLine ? "ask.offline" : e instanceof ApiError ? e.messageKey : "ask.error");
    } finally { setBusy(false); }
  }
  function submit(e: FormEvent) { e.preventDefault(); void ask(q); }
  function speak() {
    setListening(true);
    const l = listen(lang, {
      onHeard: (txt, final) => { setQ(txt); if (final) { l.stop(); setListening(false); void ask(txt); } },
      onCommand: () => undefined,
      onError: () => setListening(false),
    });
    setTimeout(() => { l.stop(); setListening(false); }, 10_000);
  }

  return (
    <Page title={t("ask.title")} lead={t("ask.lead")}>
      <Banner tone="error" title={t("ask.emergencyTitle")}>
        <p>{t("ask.emergencyBody")}</p>
        <div className="actions-inline">
          <a className="btn btn-danger" href="tel:119"><Phone aria-hidden="true" /> {t("ask.call119")}</a>
          <LinkButton href={href("emergency")}>{t("ask.befast")}</LinkButton>
        </div>
      </Banner>
      <form onSubmit={submit} className="ask-form">
        <TextField label={t("ask.question")} value={q} onChange={setQ} maxLength={600} data-testid="ask-input" />
        <div className="actions-inline">
          <Button type="submit" variant="primary" icon={Send} disabled={busy || q.trim().length < 2}>{t("ask.send")}</Button>
          {voiceSupported() && <Button icon={Mic} onClick={speak} disabled={listening || busy}>{listening ? t("ask.listening") : t("ask.speak")}</Button>}
        </div>
      </form>
      <div className="ask-examples" aria-label={t("ask.examples")}>
        {[0, 1, 2, 3].map((i) => (
          <button key={i} type="button" className="chip" onClick={() => { const x = t(`ask.ex.${i}` as "ask.ex.0"); setQ(x); void ask(x); }}>
            {t(`ask.ex.${i}` as "ask.ex.0")}
          </button>
        ))}
      </div>
      {busy && <p role="status">{t("ask.thinking")}</p>}
      {err && <Banner tone="info" live>{t(err as "ask.error")}</Banner>}
      {reply && (
        reply.route === "emergency" ? (
          <Banner tone="error" live title={t("ask.emergencyTitle")}>
            <p data-testid="ask-answer" data-route={reply.route}>{reply.text}</p>
            <a className="btn btn-danger" href="tel:119"><Phone aria-hidden="true" /> {t("ask.call119")}</a>
          </Banner>
        ) : (
          <Card title={reply.route === "clinician" ? t("ask.routeClinician") : t("ask.title")}>
            <p data-testid="ask-answer" data-route={reply.route}>{reply.text}</p>
            {reply.ai && <p className="muted"><Sparkles aria-hidden="true" className="inline-icon" /> {t("coach.aiBadge")}</p>}
            {(reply.sources ?? []).length > 0 && (
              <p>{t("ask.sources")}: {(reply.sources ?? []).map((s, i) => <span key={s.id}>{i > 0 && ", "}<a href={s.route}>{s.title}</a></span>)}</p>
            )}
            {reply.safety_note && <Banner tone="warning">{reply.safety_note}</Banner>}
          </Card>
        )
      )}
      <p className="muted">{t("ask.note")}</p>
    </Page>
  );
}

export function WeeklySummaryCard({ patientId }: { patientId: string }) {
  const { t, lang } = useT();
  const [r, setR] = useState<Reply | null>(null);
  useEffect(() => {
    api.GET("/api/v1/patients/{patient_id}/coach/weekly-summary", { params: { path: { patient_id: patientId }, query: { lang } } })
      .then(unwrap).then(setR).catch(() => setR(null));
  }, [patientId, lang]);
  if (!r) return null;
  return (
    <Card title={t("coach.weeklyTitle")}>
      <p data-testid="weekly-summary">{r.text}</p>
      {r.ai && <p className="muted"><Sparkles aria-hidden="true" className="inline-icon" /> {t("coach.aiBadge")}</p>}
    </Card>
  );
}

export function PlanLogCard({ patientId }: { patientId: string }) {
  const { t, lang, fmt } = useT();
  const reason = useReason();
  const [rows, setRows] = useState<Schemas["PlanHistoryOut"][] | null>(null);
  useEffect(() => {
    api.GET("/api/v1/patients/{patient_id}/plan/history", { params: { path: { patient_id: patientId }, query: { days: 14 } } })
      .then(unwrap).then(setRows).catch(() => setRows([]));
  }, [patientId]);
  if (!rows) return null;
  const changes = rows.filter((r) => r.action !== "hold" || r.rule !== "R8");
  return (
    <Card title={t("coach.planLogTitle")}>
      {changes.length === 0 ? <p className="muted">{t("coach.planLogNone")}</p> : (
        <ul className="list" data-testid="plan-log">
          {changes.map((r) => (
            <li key={`${r.day}-${r.exercise_slug}`} className="list-item">
              <span className="list-main"><strong>{exerciseTitle(r.exercise_slug, lang, t as never)}</strong> · {fmt.date(r.day)}<br />
                {reason(r.reason, r.params)}</span>
              <span className={`plan-pill plan-${r.action}`}>{t(`coach.action.${r.action}` as "coach.action.hold")} · {t("coach.rule", { rule: r.rule })}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DigestCard({ sessionId }: { sessionId: string }) {
  const { t, lang } = useT();
  const [r, setR] = useState<Reply | null>(null);
  useEffect(() => {
    api.GET("/api/v1/sessions/{session_id}/digest", { params: { path: { session_id: sessionId }, query: { lang } } })
      .then(unwrap).then(setR).catch(() => setR(null));
  }, [sessionId, lang]);
  if (!r) return null;
  return (
    <Card title={t("coach.digestTitle")} tone="soft">
      <p data-testid="session-digest">{r.text}</p>
      {r.ai && <p className="muted"><Sparkles aria-hidden="true" className="inline-icon" /> {t("coach.aiBadge")}</p>}
    </Card>
  );
}
