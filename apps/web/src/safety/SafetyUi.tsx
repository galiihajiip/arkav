/**
 * Session safety UI (Block 15): the symptom check before movement practice (route-level gate), the check after
 * practice, the standing-exercise checklist, and the rest prompt on the camera stage. Rules live in ./safety.ts.
 */
import { AlertTriangle, Check, Coffee, Home, Phone, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth, useT } from "../app/context";
import { href, navigate, type Route } from "../app/router";
import { tts } from "../audio/tts";
import { Banner, Button, Card, ChoiceGroup, ConfirmDialog, LinkButton, MultiChoice, Page } from "../components/ui";
import { enqueue } from "../offline/outbox";
import {
  addPracticeMs, DAILY_SOFT_CAP_MS, EMPTY_ANSWERS, evaluate, gateState, loadDay, QUESTIONS, recordDecision, REST_BREAK_S, REST_EVERY_MS,
  toSymptomRecord, updateDay, type CheckContext, type Decision, type RedFlag, type SymptomAnswers,
} from "./safety";

export const PAIN_FACES = [
  { value: 0, emoji: "😀" }, { value: 2, emoji: "🙂" }, { value: 4, emoji: "😐" },
  { value: 6, emoji: "🙁" }, { value: 8, emoji: "😣" }, { value: 10, emoji: "😭" },
] as const;
export const FATIGUE_LEVELS = [{ value: 0, emoji: "💪" }, { value: 3, emoji: "🙂" }, { value: 7, emoji: "🥱" }, { value: 10, emoji: "😴" }] as const;

/** Whose safety state this device keeps: the signed-in patient, else "guest" (members practising on their own). */
function useOwner() {
  const { user } = useAuth();
  return user?.role === "patient" ? user.id : user ? `member.${user.id}` : "guest";
}

/** Send a symptom check to the server via the outbox (patients with the cloud_sync consent only). */
function useRecordCheck() {
  const { user, consents } = useAuth();
  return (a: SymptomAnswers, context: CheckContext, sessionId: string | null) => {
    if (user?.role !== "patient" || !consents.cloud_sync) return false;
    void enqueue(user.id, { symptom_checks: [toSymptomRecord(a, context, sessionId)] });
    return true;
  };
}

/** Escalation: stop the session and open the Emergency page in its "stop" mode with what was reported. */
export function escalate(flags: RedFlag[] | string[], from: "check" | "befast" | "face", signs: string[] = []) {
  tts.cancel();
  const q: Record<string, string> = { stop: "1", from };
  if (flags.length) q.flags = flags.join(",");
  if (signs.length) q.signs = signs.join(",");
  navigate("emergency", {}, q);
}

// ---- The question flow (one question per screen) ----------------------------------------------------------------

export function SymptomCheck({ context, onDone }: { context: CheckContext; onDone: (d: Decision, a: SymptomAnswers) => void }) {
  const { t, lang } = useT();
  const qs = QUESTIONS[context];
  const [i, setI] = useState(0);
  const [a, setA] = useState<SymptomAnswers>(EMPTY_ANSWERS);
  const q = qs[i]!;
  const label = t(`sc.q.${q}` as "sc.q.pain");
  useEffect(() => () => tts.cancel(), []);

  function answer(v: number | boolean) {
    const next = { ...a, [q]: v } as SymptomAnswers;
    setA(next);
    const d = evaluate(next);
    // A red flag (or pain too high to practise) ends the check at once; otherwise continue to the last question.
    if (d.kind === "stop" || (d.kind === "rest" && d.reason === "pain") || i === qs.length - 1) onDone(d, next);
    else setI(i + 1);
  }
  const yesNo = (
    <div className="sc-yesno">
      <Button variant="danger" block icon={Check} onClick={() => answer(true)} data-testid="sc-yes">{t("sc.yes")}</Button>
      <Button variant="primary" block icon={X} onClick={() => answer(false)} data-testid="sc-no">{t("sc.no")}</Button>
    </div>
  );
  return (
    <Page title={t(context === "pre_session" ? "sc.preTitle" : "sc.postTitle")} step={t("sc.step", { n: i + 1, total: qs.length })}
      lead={i === 0 ? t("sc.lead") : undefined}
      secondary={i > 0 ? <Button block onClick={() => setI(i - 1)}>{t("common.back")}</Button> : <Button block icon={Home} onClick={() => navigate("home")}>{t("common.toHome")}</Button>}>
      <div className="sc-question" data-testid="sc-question" data-q={q}>
        <p className="sc-q-text" id="sc-q">{label}</p>
        <Button icon={Volume2} onClick={() => tts.speak(label, lang)}>{t("sc.readAloud")}</Button>
      </div>
      {q === "pain" ? (
        <div className="sc-faces" role="radiogroup" aria-labelledby="sc-q">
          {PAIN_FACES.map((f) => (
            <button key={f.value} type="button" role="radio" aria-checked={a.pain === f.value} className="choice sc-face"
              aria-label={`${t(`sc.pain.${f.value}` as "sc.pain.0")}, ${t("sc.painScale", { n: f.value })}`} onClick={() => answer(f.value)}>
              <span className="sc-emoji" aria-hidden="true">{f.emoji}</span>
              <span className="sc-num" aria-hidden="true">{f.value}</span>
              <span className="choice-desc" aria-hidden="true">{t(`sc.pain.${f.value}` as "sc.pain.0")}</span>
            </button>
          ))}
        </div>
      ) : q === "fatigue" ? (
        <div className="sc-faces sc-faces-4" role="radiogroup" aria-labelledby="sc-q">
          {FATIGUE_LEVELS.map((f) => (
            <button key={f.value} type="button" role="radio" aria-checked={a.fatigue === f.value} className="choice sc-face" onClick={() => answer(f.value)}>
              <span className="sc-emoji" aria-hidden="true">{f.emoji}</span>
              <span className="choice-label">{t(`sc.fatigue.${f.value}` as "sc.fatigue.0")}</span>
            </button>
          ))}
        </div>
      ) : yesNo}
    </Page>
  );
}

// ---- The gate before movement practice --------------------------------------------------------------------------

/** E2E hook: specs that are not about safety mark today's check as done (window.__REGAIN_SAFETY_CHECKED__). */
const testChecked = () => (window as unknown as { __REGAIN_SAFETY_CHECKED__?: boolean }).__REGAIN_SAFETY_CHECKED__ === true;

/**
 * Wraps a movement-practice screen: shows the symptom check first (once per 4 hours), stops on a red flag, rests on
 * high pain/fatigue, and suggests a lighter session on moderate pain/fatigue. The screen mounts only once it is safe.
 */
export function SafetyGate({ route, children }: { route: Route; children: ReactNode }) {
  const { t } = useT();
  const owner = useOwner();
  const recordCheck = useRecordCheck();
  const [day, setDay] = useState(() => loadDay(owner));
  const [lighter, setLighter] = useState<Decision | null>(null);
  const [confirm, setConfirm] = useState<"override" | "rest" | null>(null);
  const [shared, setShared] = useState(false);
  useEffect(() => setDay(loadDay(owner)), [owner]);
  // A therapist running a calibration session on their own device is present and responsible: no gate.
  if (route.query.get("calibrate") === "1" || testChecked()) return <>{children}</>;

  const state = gateState(day);
  if (lighter) {
    const reason = lighter.kind === "lighter" ? lighter.reason : "fatigue";
    return (
      <Page title={t("sc.lighterTitle")} primary={<Button variant="primary" block onClick={() => setLighter(null)} data-testid="sc-continue">{t("sc.continueLighter")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("common.toHome")}</Button>}>
        <Banner tone="info" live>{t(reason === "pain" ? "sc.lighterPain" : "sc.lighterFatigue")}</Banner>
      </Page>
    );
  }
  if (state === "open") return <>{children}</>;
  if (state === "check") {
    return (
      <SymptomCheck context="pre_session" onDone={(d, a) => {
        const sent = recordCheck(a, "pre_session", null);
        setShared(sent);
        recordDecision(owner, d, "pre_session");
        setDay(updateDay(owner, () => ({ pain: a.pain })));
        if (d.kind === "stop") escalate(d.flags, "check");
        else if (d.kind === "lighter") setLighter(d);
      }} />
    );
  }
  const blocked = state === "blocked";
  return (
    <Page title={t(blocked ? "sc.blockedTitle" : "sc.restTitle")}
      primary={<LinkButton variant="primary" block icon={Home} href={href("home")}>{t("common.toHome")}</LinkButton>}
      secondary={<Button block onClick={() => setConfirm(blocked ? "override" : "rest")} data-testid="sc-override">{t(blocked ? "sc.override" : "sc.restOverride")}</Button>}>
      {blocked ? (
        <>
          <Banner tone="error" title={t("sc.blockedTitle")}>{t("sc.blockedBody")}</Banner>
          <a className="btn btn-danger btn-block btn-call" href="tel:119"><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>
          <LinkButton block icon={AlertTriangle} href={href("emergency")}>{t("sc.toEmergency")}</LinkButton>
        </>
      ) : (
        <Banner tone="warning" title={t("sc.restTitle")} live>
          <p>{day.reason === "fatigue" ? t("sc.restFatigue") : t("sc.restPain", { pain: day.pain ?? 7 })}</p>
          {shared && <p>{t("sc.restShared")}</p>}
        </Banner>
      )}
      <ConfirmDialog open={confirm !== null} title={t(confirm === "override" ? "sc.overrideTitle" : "sc.restOverride")}
        confirmLabel={t(confirm === "override" ? "sc.overrideConfirm" : "sc.continueLighter")} cancelLabel={t("common.cancel")}
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); setDay(updateDay(owner, () => ({ override: true }))); }}>
        <p>{t(confirm === "override" ? "sc.overrideBody" : "sc.restOverrideBody")}</p>
      </ConfirmDialog>
    </Page>
  );
}

// ---- After practice ---------------------------------------------------------------------------------------------

const FLAGS: RedFlag[] = ["chest_pain", "new_weakness", "dizziness", "fall"];

/** Compact check on the result page: pain faces, then "anything new?" with the red-flag list. */
export function PostSessionCheck({ sessionId, onPain }: { sessionId: string | null; onPain?: (pain: number) => void }) {
  const { t } = useT();
  const owner = useOwner();
  const recordCheck = useRecordCheck();
  const [pain, setPain] = useState<number | null>(null);
  const [anyNew, setAnyNew] = useState<"none" | "some" | null>(null);
  const [flags, setFlags] = useState<RedFlag[]>([]);
  const [done, setDone] = useState(false);
  const sentFor = useRef<string | null>(null);

  /** Record what is known so far. Re-sends only when the content changed (pain or flags), never twice the same. */
  function record(p: number | null, withFlags: RedFlag[]) {
    const a: SymptomAnswers = {
      ...EMPTY_ANSWERS, pain: p, chest: withFlags.includes("chest_pain"), newWeakness: withFlags.includes("new_weakness"),
      dizzy: withFlags.includes("dizziness"), fall: withFlags.includes("fall"),
    };
    const d = evaluate(a);
    const key = JSON.stringify([p, [...withFlags].sort()]);
    if (sentFor.current !== key) { recordCheck(a, "post_session", sessionId); sentFor.current = key; }
    recordDecision(owner, d, "post_session");
    return d;
  }
  function submit(withFlags: RedFlag[]) {
    const d = record(pain, withFlags);
    setDone(true);
    if (d.kind === "stop") escalate(d.flags, "check");
  }

  return (
    <Card title={t("sc.after")}>
      <div className="sc-faces" role="radiogroup" aria-label={t("sc.q.pain")} data-testid="post-pain">
        {PAIN_FACES.map((f) => (
          <button key={f.value} type="button" role="radio" aria-checked={pain === f.value} className="choice sc-face"
            aria-label={`${t(`sc.pain.${f.value}` as "sc.pain.0")}, ${t("sc.painScale", { n: f.value })}`}
            onClick={() => { setPain(f.value); setDone(false); record(f.value, anyNew === "some" ? flags : []); onPain?.(f.value); }}>
            <span className="sc-emoji" aria-hidden="true">{f.emoji}</span>
            <span className="sc-num" aria-hidden="true">{f.value}</span>
            <span className="choice-desc" aria-hidden="true">{t(`sc.pain.${f.value}` as "sc.pain.0")}</span>
          </button>
        ))}
      </div>
      {pain !== null && pain >= 7 && <Banner tone="warning" title={t("ex.feelingHighTitle")}>{t("sc.postRest")}</Banner>}
      <ChoiceGroup<"none" | "some"> legend={t("sc.anyNew")} value={anyNew} onChange={(v) => { setAnyNew(v); setDone(false); if (v === "none") { setFlags([]); submit([]); } }} options={[
        { value: "none", label: t("sc.noneNew") }, { value: "some", label: t("sc.someNew") },
      ]} />
      {anyNew === "some" && (
        <>
          <MultiChoice<RedFlag> legend={t("sc.whichNew")} value={flags} onChange={setFlags} columns={1}
            options={FLAGS.map((f) => ({ value: f, label: t(`sc.flag.${f}` as "sc.flag.fall") }))} />
          <Button variant="primary" block disabled={!flags.length} onClick={() => submit(flags)} data-testid="post-send">{t("sc.send")}</Button>
        </>
      )}
      {done && !flags.length && <Banner tone="ok" live>{t("sc.thanks")}</Banner>}
    </Card>
  );
}

// ---- Standing exercises -----------------------------------------------------------------------------------------

const STAND_ITEMS = ["companion", "chair", "floor", "shoes"] as const;
type StandItem = (typeof STAND_ITEMS)[number];

/** Checklist for exercises done standing (sit-to-stand): Start opens only when everything is ticked. */
export function StandingGate({ onReady }: { onReady: (ready: boolean) => void }) {
  const { t } = useT();
  const [v, setV] = useState<StandItem[]>([]);
  return (
    <Card title={t("stand.title")}>
      <MultiChoice<StandItem> legend={t("stand.lead")} value={v} columns={1} onChange={(x) => { setV(x); onReady(x.length === STAND_ITEMS.length); }}
        options={STAND_ITEMS.map((k) => ({ value: k, label: t(`stand.${k}` as "stand.chair") }))} />
      <details className="details">
        <summary>{t("stand.tipsTitle")}</summary>
        <ol className="steps">{[0, 1, 2, 3].map((i) => <li key={i}>{t(`stand.tip.${i}` as "stand.tip.0")}</li>)}</ol>
      </details>
    </Card>
  );
}

// ---- Rest prompt on the camera stage ----------------------------------------------------------------------------

const restEvery = () => (window as unknown as { __REGAIN_REST_EVERY_MS__?: number }).__REGAIN_REST_EVERY_MS__ ?? REST_EVERY_MS;

/** Counts camera-practice time while the stage is live; asks for a rest every 15 minutes (session time cap). */
export function RestPrompt({ active, onFinish }: { active: boolean; onFinish: () => void }) {
  const { t, lang } = useT();
  const owner = useOwner();
  const [elapsed, setElapsed] = useState(0);
  const nextAt = useRef(restEvery());
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState<number | null>(null);
  const [daily, setDaily] = useState(() => loadDay(owner).practiceMs);

  useEffect(() => {
    if (!active || open || resting !== null) return;
    let last = performance.now(), unsaved = 0;
    const id = setInterval(() => {
      const now = performance.now(), dt = now - last;
      last = now; unsaved += dt;
      setElapsed((e) => {
        const n = e + dt;
        if (n >= nextAt.current) {
          setDaily(addPracticeMs(owner, unsaved)); unsaved = 0;
          setOpen(true);
          tts.speak(`${t("rest.title", { min: Math.round(n / 60000) })}. ${t("rest.body")}`, lang);
        }
        return n;
      });
      if (unsaved > 30_000) { setDaily(addPracticeMs(owner, unsaved)); unsaved = 0; }
    }, 1000);
    return () => { clearInterval(id); if (unsaved > 0) addPracticeMs(owner, unsaved); };
  }, [active, open, resting, owner, t, lang]);

  useEffect(() => {
    if (resting === null) return;
    if (resting <= 0) { setResting(null); return; }
    const id = setTimeout(() => setResting((r) => (r === null ? null : r - 1)), 1000);
    return () => clearTimeout(id);
  }, [resting]);

  if (resting !== null) {
    const m = Math.floor(resting / 60), s = resting % 60;
    return (
      <div className="stage-center stage-rest" role="status" data-testid="rest-counting">
        <Coffee aria-hidden="true" className="stage-rest-icon" />
        <p className="stage-big">{t("rest.counting", { time: `${m}:${String(s).padStart(2, "0")}` })}</p>
        <Button variant="primary" onClick={() => setResting(null)}>{t("rest.resume")}</Button>
      </div>
    );
  }
  if (!open) return null;
  const overDaily = daily >= DAILY_SOFT_CAP_MS;
  const close = () => { setOpen(false); nextAt.current = elapsed + restEvery() * (2 / 3); };
  return (
    <div className="stage-center stage-rest" role="alertdialog" aria-labelledby="rest-title" data-testid="rest-prompt">
      <p id="rest-title" className="stage-big">{t("rest.title", { min: Math.round(elapsed / 60000) })}</p>
      <p>{t("rest.body")}</p>
      {overDaily && <p>{t("rest.daily", { min: Math.round(daily / 60000) })}</p>}
      <div className="stage-problem-actions">
        <Button variant={overDaily ? "secondary" : "primary"} icon={Coffee} onClick={() => { setOpen(false); nextAt.current = elapsed + restEvery(); setResting(REST_BREAK_S); }}>
          {t("rest.take", { min: REST_BREAK_S / 60 })}
        </Button>
        <Button variant={overDaily ? "primary" : "secondary"} onClick={() => { setOpen(false); onFinish(); }}>{t("rest.finish")}</Button>
        <Button onClick={close}>{t("rest.continue")}</Button>
      </div>
    </div>
  );
}
