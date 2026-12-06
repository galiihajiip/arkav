import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { adlTaskById, exerciseById, testDue } from "@regain/vision";
import { PersonalModelsCard } from "./Personal";
import { CoachCard, PlanLogCard, useReason, WeeklySummaryCard } from "./Coach";
import { AlertPrefsCard, ExportsCard, MemberProgress, NotesCard, ProgressBody, StreakCard, TriageBadge, useProgress } from "./ProgressViews";
import { FunctionTrendCard } from "./FTest";
import { remindersOf, TherapistRemindersCard } from "./Learn";
import { adviceFor, loadEntries, MOODS } from "../tools/journal";
import { lastSeen, loadMine, markSeen, missed } from "../tools/reminders";
import {
  AlertTriangle, BookOpen, Brain, MessageCircleQuestion, Check, ClipboardCheck, Download, Eye, FlipHorizontal2, Gamepad2, Hand, Link2, MessageSquareText, Mic, Play,
  ScanFace, Smartphone, SmilePlus, UserPlus, Utensils, Zap,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth, useT } from "../app/context";
import { href, navigate } from "../app/router";
import { Banner, Button, Card, Empty, LinkButton, Loading, Page, Stat, TextField, Toggle } from "../components/ui";
import { recentHistory, type LocalSession } from "../offline/history";
import { platform, usePwa } from "../pwa/pwa";

type Programme = Schemas["ProgrammeOut"];

function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => alive && setState({ data, loading: false }))
      .catch((e) => alive && setState({ error: e instanceof ApiError ? e.messageKey : "errors.unexpected_response", loading: false }));
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((x) => x + 1) };
}

function weekStart(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x;
}

function InstallCard() {
  const { t } = useT();
  const pwa = usePwa();
  if (pwa.installed) return null;
  if (pwa.canInstall) {
    return <Banner tone="info" title={t("install.title")} action={<Button icon={Download} onClick={() => void pwa.install()}>{t("install.button")}</Button>}>{t("install.body")}</Banner>;
  }
  if (platform() === "ios") return <Banner tone="info" title={t("install.title")}>{t("install.ios")}</Banner>;
  return null;
}

export function PatientHome() {
  const { t, fmt, lang } = useT();
  const { user, offline } = useAuth();
  const prog = useAsync(() => api.GET("/api/v1/patients/{patient_id}/programme", { params: { path: { patient_id: user!.id } } }).then(unwrap), [user?.id]);
  // Today's adaptive plan (dose + reason per exercise); offline it falls back to the prescription as stored.
  const plan = useAsync(() => api.GET("/api/v1/patients/{patient_id}/plan/today", { params: { path: { patient_id: user!.id } } }).then(unwrap), [user?.id]);
  const reason = useReason();
  const progress = useProgress(user?.id);
  const planBy = new Map((plan.data?.items ?? []).map((i) => [i.exercise_slug, i]));
  const [history, setHistory] = useState<LocalSession[]>([]);
  useEffect(() => { recentHistory().then(setHistory).catch(() => setHistory([])); }, []);
  const week = useMemo(() => {
    const ws = weekStart();
    const s = history.filter((h) => new Date(h.startedAt) >= ws);
    return { sessions: s.length, days: new Set(s.map((h) => h.startedAt.slice(0, 10))).size, reps: s.reduce((a, h) => a + h.reps, 0) };
  }, [history]);
  const items: { slug: string; reps: number; sets: number; query?: Record<string, string> }[] = (prog.data as Programme | null | undefined)?.items.map((i) => ({
    slug: i.exercise_slug, reps: i.reps ?? 10, sets: i.sets ?? 2,
    query: { ...(i.posture_cues ? { cues: "1" } : {}), ...((i.amplify ?? 1) > 1 ? { amp: String(i.amplify) } : {}) } }))
    ?? [{ slug: "open_hand", reps: 10, sets: 2 }, { slug: "lift_wrist", reps: 10, sets: 2 }];
  const first = items.find((i) => exerciseById(i.slug)) ?? items[0]!;
  // Today's journal advice (a tiring or painful day → lighter), weekly function test, reminders missed while closed.
  const owner = user?.id ?? "guest";
  const advice = adviceFor(loadEntries(owner));
  const ftDue = testDue(localStorage.getItem(`regain.ft.last.${owner}.ft_blocks`));
  const { patient } = useAuth();
  const [missedNow] = useState(() => {
    const rs = [...loadMine(owner), ...remindersOf(patient?.profile.extra)];
    const m = missed(rs, lastSeen(owner), new Date());
    markSeen(owner);
    return m;
  });

  return (
    <Page title={t("home.greeting", { name: user?.display_name ?? "" })} lead={fmt.weekdayDate(new Date())}
      primary={<LinkButton variant="primary" block icon={Play} href={href("exercise", {}, { ex: first.slug })}>{t("home.start")}</LinkButton>}>
      {offline && <Banner tone="info">{t("home.offlineAccount")}</Banner>}
      {missedNow.length > 0 && (
        <Banner tone="info" title={t("rem.missedTitle")}>{missedNow.map((m) => t(`learn.kind.${m.r.kind}` as "learn.kind.swallow") + (m.r.text ? `: ${m.r.text}` : "")).join(" · ")}</Banner>
      )}
      {advice.light && <Banner tone="info" title={t("journal.lightTitle")}>{t(advice.reason === "pain" ? "journal.lightPain" : "journal.lightTired")}</Banner>}
      <Card title={t("home.today")}>
        {prog.loading && <Loading label={t("common.loading")} />}
        {!prog.loading && !prog.data && <p className="muted">{t("home.defaultPlan")}</p>}
        <ol className="plan">
          {items.map((i) => {
            const def = exerciseById(i.slug);
            const p = planBy.get(i.slug);
            const adapted = p && p.reason !== "not_adapted";
            if (p && p.action === "rest") {
              return (
                <li key={i.slug} className="plan-item" data-testid="plan-item" data-action="rest">
                  <span className="plan-name">{exerciseTitle(i.slug, lang, t)}</span>
                  <span className="plan-dose"><strong>{t("coach.restToday")}</strong></span>
                  <span className="plan-reason">{reason(p.reason, p.params)}</span>
                </li>
              );
            }
            return (
              <li key={i.slug} className="plan-item" data-testid="plan-item" data-action={p?.action ?? "none"}>
                <span className="plan-name">{exerciseTitle(i.slug, lang, t)}
                  {adapted && <span className={`plan-pill plan-${p.action}`}>{t(`coach.action.${p.action}`)}</span>}</span>
                <span className="plan-dose">{adapted ? t("coach.dose", { sets: p.dose.sets, reps: p.dose.reps, level: p.dose.level }) : t("home.dose", { sets: i.sets, reps: i.reps })}</span>
                {adapted && <span className="plan-reason" data-testid="plan-reason">{reason(p.reason, p.params)}</span>}
                {def ? <LinkButton href={href("exercise", {}, { ex: i.slug, ...i.query, ...(adapted ? { reps: String(p.dose.reps), sets: String(p.dose.sets) } : {}) })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("game_") ? <LinkButton href={href("games", {}, { g: i.slug.slice(5), ...(i.query?.amp ? { amp: i.query.amp } : {}) })} icon={Play}>{t("home.play")}</LinkButton>
                  : i.slug.startsWith("speech_") ? <LinkButton href={href("speech", {}, { task: i.slug })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("mirror_") ? <LinkButton href={href("mirror", {}, { move: i.slug })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("aot_") ? <LinkButton href={href("observe", {}, { ex: i.slug })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("cog_") ? <LinkButton href={href("cognition", {}, { game: i.slug })} icon={Play}>{t("home.play")}</LinkButton>
                  : i.slug.startsWith("face_") ? <LinkButton href={href("face", {}, { mode: "exercise", move: i.slug })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("adl_") ? <LinkButton href={href("adl", {}, { task: i.slug })} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("ft_") ? <LinkButton href={href("ftest")} icon={Play}>{t("home.do")}</LinkButton>
                  : i.slug.startsWith("phone_") ? <LinkButton href={href("sensor")} icon={Play}>{t("home.do")}</LinkButton>
                  : <span className="muted">{t("home.comingSoon")}</span>}
              </li>
            );
          })}
        </ol>
      </Card>
      {progress.data && <StreakCard progress={progress.data} />}
      {user && <CoachCard patientId={user.id} />}
      <Card title={t("home.thisWeek")}>
        <div className="stats">
          <Stat label={t("home.days")} value={fmt.number(week.days)} />
          <Stat label={t("home.sessions")} value={fmt.number(week.sessions)} />
          <Stat label={t("home.reps")} value={fmt.number(week.reps)} />
        </div>
        <p className="muted">{week.sessions ? t("home.encourage") : t("home.firstOfWeek")}</p>
      </Card>
      <Card title={t("home.speech")} tone="soft" actions={<LinkButton icon={Mic} href={href("speech")}>{t("home.speechOpen")}</LinkButton>}>
        <p>{t("home.speechBody")}</p>
      </Card>
      <Card title={t("home.mirror")} tone="soft" actions={<>
        <LinkButton icon={FlipHorizontal2} href={href("mirror")}>{t("home.mirrorOpen")}</LinkButton>
        <LinkButton icon={Eye} href={href("observe")}>{t("home.observeOpen")}</LinkButton></>}>
        <p>{t("home.mirrorBody")}</p>
      </Card>
      <Card title={t("home.cog")} tone="soft" actions={<LinkButton icon={Brain} href={href("cognition")}>{t("home.cogOpen")}</LinkButton>}>
        <p>{t("home.cogBody")}</p>
      </Card>
      <Card title={t("home.face")} tone="soft" actions={<LinkButton icon={ScanFace} href={href("face")}>{t("home.faceOpen")}</LinkButton>}>
        <p>{t("home.faceBody")}</p>
      </Card>
      <Card title={t("home.games")} tone="soft" actions={<LinkButton icon={Gamepad2} href={href("games")}>{t("home.playGames")}</LinkButton>}>
        <p>{t("home.gamesBody")}</p>
      </Card>
      <Card title={t("home.adl")} tone="soft" actions={<LinkButton icon={Utensils} href={href("adl")}>{t("home.adlOpen")}</LinkButton>}>
        <p>{t("home.adlBody")}</p>
      </Card>
      <Card title={t("home.tools")} tone="soft">
        <div className="tool-links">
          <LinkButton icon={MessageSquareText} href={href("aac")}>{t("aac.title")}</LinkButton>
          <LinkButton icon={Hand} href={href("weakhand")}>{t("weak.title")}</LinkButton>
          <LinkButton icon={SmilePlus} href={href("journal")}>{t("journal.title")}</LinkButton>
          <LinkButton icon={ClipboardCheck} href={href("ftest")}>{ftDue ? t("home.ftDue") : t("ft.title")}</LinkButton>
          <LinkButton icon={Smartphone} href={href("sensor")}>{t("sensor.title")}</LinkButton>
          <LinkButton icon={Zap} href={href("emg")}>{t("emg.title")}</LinkButton>
          <LinkButton icon={BookOpen} href={href("learn")}>{t("learn.title")}</LinkButton>
        </div>
      </Card>
      <InstallCard />
    </Page>
  );
}

export function ProgressScreen() {
  const { t, fmt, lang } = useT();
  const { user } = useAuth();
  const server = useProgress(user?.role === "patient" ? user.id : null);
  const [history, setHistory] = useState<LocalSession[] | null>(null);
  useEffect(() => { recentHistory(100).then(setHistory).catch(() => setHistory([])); }, []);
  if (server.data && server.data.active_days > 0) {
    return (
      <Page title={t("progress.title")} lead={t("progress.lead")}>
        <ProgressBody progress={server.data} />
        {user && <NotesCard patientId={user.id} canWrite={false} />}
      </Page>
    );
  }
  if (!history) return <Loading label={t("common.loading")} />;
  const ws = weekStart();
  const firstWeek = history.length ? weekStart(new Date(history[history.length - 1]!.startedAt)) : null;
  const sum = (from: Date, to: Date) => history.filter((h) => new Date(h.startedAt) >= from && new Date(h.startedAt) < to).reduce((a, h) => a + h.reps, 0);
  const thisWeek = sum(ws, new Date(ws.getTime() + 7 * 864e5));
  const week1 = firstWeek ? sum(firstWeek, new Date(firstWeek.getTime() + 7 * 864e5)) : 0;
  return (
    <Page title={t("progress.title")} lead={t("progress.lead")}>
      {history.length === 0 ? (
        <Empty title={t("progress.empty")}><LinkButton variant="primary" icon={Play} href={href("exercise")}>{t("home.start")}</LinkButton></Empty>
      ) : (
        <>
          <Card title={t("progress.compare")}>
            <div className="stats">
              <Stat label={t("progress.firstWeek")} value={fmt.number(week1)} hint={t("home.reps")} />
              <Stat label={t("progress.thisWeek")} value={fmt.number(thisWeek)} hint={t("home.reps")} />
            </div>
          </Card>
          <Card title={t("progress.recent")}>
            <ul className="list">
              {history.slice(0, 30).map((h) => (
                <li key={h.id} className="list-item">
                  <span className="list-main">{exerciseTitle(h.exercise, lang, t)}</span>
                  <span>{t("progress.reps", { reps: h.reps, target: h.target })}</span>
                  <span className="muted">{fmt.dateTime(h.startedAt)} · {t(h.synced === "queued" ? "progress.synced" : "progress.deviceOnly")}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </Page>
  );
}

export function MemberHome() {
  const { t, tAny, fmt } = useT();
  const { user } = useAuth();
  const list = useAsync(() => api.GET("/api/v1/patients").then(unwrap), [user?.id]);
  return (
    <Page title={t("member.title")} lead={t(user?.role === "therapist" ? "member.leadTherapist" : "member.leadCaregiver")}
      primary={<LinkButton variant="primary" block icon={UserPlus} href={href("link")}>{t("member.add")}</LinkButton>}>
      {user?.role === "therapist" && !user.verified && <Banner tone="warning">{t("member.unverified")}</Banner>}
      {list.loading && <Loading label={t("common.loading")} />}
      {list.error && <Banner tone="error" action={<Button onClick={list.reload}>{t("common.tryAgain")}</Button>}>{tAny(list.error, "errors.unexpected_response")}</Banner>}
      {list.data && list.data.length === 0 && <Empty icon={Link2} title={t("member.empty")}>{t("member.emptyBody")}</Empty>}
      {list.data && list.data.length > 0 && (
        <ul className="list">
          {list.data.map((p) => (
            <li key={p.id} className="list-item">
              <a className="list-main" href={href("patient", { id: p.id })}>{p.display_name}</a>
              <TriageBadge level={p.triage ?? "green"} reasons={p.triage_reasons ?? []} />
              <span className="muted">{p.last_session_at ? t("member.lastSession", { when: fmt.relative(p.last_session_at) }) : t("member.noSession")}</span>
              {p.open_alerts > 0 && <span className="pill pill-warning"><AlertTriangle aria-hidden="true" /> {t("member.alerts", { count: p.open_alerts })}</span>}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function PatientDetailScreen({ id }: { id: string }) {
  const { t, tAny, fmt, lang } = useT();
  const { user } = useAuth();
  const data = useAsync(async () => {
    const path = { params: { path: { patient_id: id } } };
    const [p, s, a] = await Promise.all([
      api.GET("/api/v1/patients/{patient_id}", path).then(unwrap),
      api.GET("/api/v1/patients/{patient_id}/sessions", { params: { path: { patient_id: id }, query: { limit: 10 } } }).then(unwrap),
      api.GET("/api/v1/patients/{patient_id}/alerts", { params: { path: { patient_id: id }, query: { open_only: true } } }).then(unwrap),
    ]);
    return { p, s, a };
  }, [id]);
  if (data.loading && !data.data) return <Loading label={t("common.loading")} />;
  if (data.error || !data.data) return <Page title={t("member.title")}><Banner tone="error">{tAny(data.error, "errors.unexpected_response")}</Banner></Page>;
  const { p, s, a } = data.data;
  return (
    <Page title={p.display_name} lead={p.is_synthetic ? t("member.synthetic") : undefined}
      secondary={<LinkButton block href={href("home")}>{t("common.back")}</LinkButton>}>
      <Card title={t("member.openAlerts")}>
        {a.length === 0 ? <p className="muted">{t("member.noAlerts")}</p> : (
          <ul className="list">
            {a.map((al) => (
              <li key={al.id} className="list-item">
                <span className="list-main"><AlertTriangle aria-hidden="true" className="inline-icon" /> {tAny(al.message_key, "errors.unexpected_response")}</span>
                <span className="muted">{fmt.dateTime(al.created_at)}</span>
                <Button icon={Check} onClick={() => void api.POST("/api/v1/alerts/{alert_id}/ack", { params: { path: { alert_id: al.id } } }).then(unwrap).then(data.reload)}>
                  {t("member.ack")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t("progress.recent")}>
        {s.items.length === 0 ? <p className="muted">{t("member.noSession")}</p> : (
          <ul className="list">
            {s.items.map((x) => (
              <li key={x.id} className="list-item">
                <a className="list-main" href={href("session", { id: x.id })}>{(x.exercises ?? []).map((e) => exerciseTitle(e, lang, t)).join(", ")}</a>
                <span>{t("member.repsDone", { reps: x.reps_completed ?? 0 })}</span>
                <span className="muted">{fmt.dateTime(x.started_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <WeeklySummaryCard patientId={id} />
      <MemberProgress patientId={id} />
      <LinkButton icon={MessageCircleQuestion} href={href("ask", {}, { patient: id })}>{t("coach.askOpen")}</LinkButton>
      <JournalCard patientId={id} />
      <FunctionTrendCard patientId={id} />
      {user?.role === "therapist" && <PlanLogCard patientId={id} />}
      {user?.role === "therapist" && <PersonalModelsCard patientId={id} />}
      {user?.role === "therapist" && <TherapistRemindersCard patientId={id} extra={p.profile.extra} />}
      {user?.role === "therapist" && <NotesCard patientId={id} canWrite />}
      <ExportsCard patientId={id} />
      <AlertPrefsCard patientId={id} canEdit={user?.role === "therapist"} />
      {user?.role === "therapist" && <ProgrammeEditor patientId={id} />}
      <p className="muted">{t("common.notMedical")}</p>
    </Page>
  );
}

/** Mood & fatigue journal entries for the family and therapist (symptom checks recorded as "daily"). */
function JournalCard({ patientId }: { patientId: string }) {
  const { t, fmt } = useT();
  const data = useAsync(() => api.GET("/api/v1/patients/{patient_id}/symptoms", { params: { path: { patient_id: patientId }, query: { limit: 30 } } }).then(unwrap), [patientId]);
  const rows = (data.data ?? []).filter((s) => s.context === "daily").slice(0, 7);
  if (!rows.length) return null;
  return (
    <Card title={t("journal.title")}>
      <ul className="list" data-testid="journal-member">
        {rows.map((s) => (
          <li key={s.id} className="list-item">
            <span className="list-main">{fmt.dateTime(s.recorded_at)}{s.note ? ` · ${s.note}` : ""}</span>
            <span>{s.mood != null ? `${MOODS[s.mood]} ${t(`journal.mood.${s.mood}` as "journal.mood.0")}` : ""}
              {s.fatigue != null ? ` · ${t("journal.fatigueShort", { v: s.fatigue })}` : ""}{s.pain != null ? ` · ${t("journal.painShort", { v: s.pain })}` : ""}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Exercise or game title for lists (games are not in the engine's exercise list). */
export function exerciseTitle(slug: string, lang: "id" | "en", t: (k: never) => string): string {
  const d = exerciseById(slug);
  if (d) return d.title[lang];
  if (slug === "game_bloom") return t("game.bloom" as never);
  if (slug === "game_catch") return t("game.catch" as never);
  if (slug === "game_pop") return t("game.pop" as never);
  if (slug.startsWith("face_")) return t(`face.move.${slug}` as never);
  if (slug === "speech") return t("speech.title" as never);
  if (slug.startsWith("speech_")) return t(`speech.task.${slug}` as never);
  if (slug === "game_balloon") return t("game.balloon" as never);
  if (slug === "cognition") return t("cog.title" as never);
  if (slug.startsWith("mirror_")) return t(`mirror.move.${slug}` as never);
  if (slug.startsWith("aot_")) return t(`aot.ex.${slug}` as never);
  if (slug.startsWith("cog_")) return t(`cog.${slug}.title` as never);
  const adl = adlTaskById(slug);
  if (adl) return adl.title[lang];
  if (slug === "ft_blocks") return t("ft.blocks" as never);
  if (slug === "ft_pegs") return t("ft.pegs" as never);
  if (slug.startsWith("phone_")) return `${t("sensor.title" as never)}: ${t(`sensor.move.${slug.slice(6)}` as never)}`;
  return slug;
}

type ProgItem = Schemas["ProgrammeItem"];

/** Therapist prescription: exercises (live in the engine), sets, reps, level and days per week. New version on save. */
function ProgrammeEditor({ patientId }: { patientId: string }) {
  const { t, tAny, lang } = useT();
  const [items, setItems] = useState<ProgItem[] | null>(null);
  const [catalog, setCatalog] = useState<Schemas["ExerciseOut"][]>([]);
  const [version, setVersion] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => {
    void (async () => {
      const [prog, ex] = await Promise.all([
        api.GET("/api/v1/patients/{patient_id}/programme", { params: { path: { patient_id: patientId } } }).then(unwrap),
        api.GET("/api/v1/exercises").then(unwrap),
      ]);
      setCatalog(ex.filter((e) => e.status === "live"));
      setItems(prog?.items ?? []);
      setVersion(prog?.version ?? null);
      setNotes(prog?.notes ?? "");
    })().catch((e) => setMsg({ tone: "error", text: tAny(e instanceof ApiError ? e.messageKey : null, "errors.unexpected_response") }));
  }, [patientId, tAny]);
  if (!items) return null;
  const titleOf = (slug: string) => { const c = catalog.find((x) => x.slug === slug); return (c?.data as { title?: { id: string; en: string } })?.title?.[lang] ?? slug; };
  const setItem = (i: number, patch: Partial<ProgItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const num = (label: string, value: number, min: number, max: number, on: (v: number) => void) => (
    <label className="prog-num">
      <span>{label}</span>
      <input className="input input-compact" type="number" inputMode="numeric" min={min} max={max} value={value}
        onChange={(e) => on(Math.max(min, Math.min(max, Number(e.target.value) || min)))} />
    </label>
  );
  async function save() {
    try {
      const out = unwrap(await api.POST("/api/v1/patients/{patient_id}/programmes", { params: { path: { patient_id: patientId } },
        body: { items: items!, notes: notes || null } }));
      setVersion(out.version);
      setMsg({ tone: "ok", text: t("prog.saved", { version: out.version }) });
    } catch (e) { setMsg({ tone: "error", text: tAny(e instanceof ApiError ? e.messageKey : null, "errors.unexpected_response") }); }
  }
  const unused = catalog.filter((c) => !items.some((i) => i.exercise_slug === c.slug));
  return (
    <Card title={t("prog.title")}>
      <p className="muted">{version ? t("prog.version", { version }) : t("prog.none")}</p>
      {msg && <Banner tone={msg.tone} live>{msg.text}</Banner>}
      <ul className="list">
        {items.map((it, i) => (
          <li key={it.exercise_slug} className="list-item prog-item">
            <span className="list-main">{titleOf(it.exercise_slug)}</span>
            <div className="prog-fields">
              {num(t("prog.sets"), it.sets ?? 2, 1, 10, (v) => setItem(i, { sets: v }))}
              {num(t("prog.reps"), it.reps ?? 10, 1, 50, (v) => setItem(i, { reps: v }))}
              {num(t("prog.level"), it.level ?? 2, 1, 3, (v) => setItem(i, { level: v }))}
              {num(t("prog.days"), it.days_per_week ?? 5, 1, 7, (v) => setItem(i, { days_per_week: v }))}
              <label className="prog-num">
                <span>{t("prog.amplify")}</span>
                <select className="input input-compact" value={String(it.amplify ?? 1)} onChange={(e) => setItem(i, { amplify: Number(e.target.value) })}>
                  <option value="1">{t("ex.amplifyOff")}</option><option value="1.5">1,5×</option><option value="2">2×</option>
                </select>
              </label>
            </div>
            <Toggle label={t("prog.postureCues")} description={t("prog.postureCuesDesc")} checked={it.posture_cues ?? false}
              onChange={(v) => setItem(i, { posture_cues: v })} />
            <Button variant="ghost" onClick={() => setItems(items.filter((_, j) => j !== i))}>{t("prog.remove")}</Button>
          </li>
        ))}
      </ul>
      {unused.length > 0 && (
        <label className="field">
          <span className="field-label">{t("prog.add")}</span>
          <select className="input" value="" onChange={(e) => e.target.value && setItems([...items, { exercise_slug: e.target.value, sets: 2, reps: 10, level: 2, days_per_week: 5 }])}>
            <option value="">{t("prog.choose")}</option>
            {unused.map((c) => <option key={c.slug} value={c.slug}>{titleOf(c.slug)}</option>)}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field-label">{t("prog.notes")}</span>
        <textarea className="input textarea" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <Button variant="primary" disabled={items.length === 0} onClick={() => void save()}>{t("prog.save")}</Button>
    </Card>
  );
}

export function LinkCodeScreen() {
  const { t, tAny } = useT();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const l = unwrap(await api.POST("/api/v1/links/accept", { body: { code } }));
      setDone(l.patient_name);
    } catch (x) { setErr(x instanceof ApiError ? x.messageKey : "errors.unexpected_response"); } finally { setBusy(false); }
  }
  if (done) {
    return <Page title={t("link.doneTitle")} lead={t("link.done", { name: done })}
      primary={<Button variant="primary" block onClick={() => navigate("home")}>{t("member.title")}</Button>} />;
  }
  return (
    <form onSubmit={submit}>
      <Page title={t("link.title")} lead={t("link.lead")}
        primary={<Button variant="primary" block type="submit" busy={busy} icon={Link2}>{t("link.button")}</Button>}
        secondary={<LinkButton block href={href("home")}>{t("link.later")}</LinkButton>}>
        {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
        <TextField label={t("link.code")} hint={t("link.codeHint")} value={code} onChange={(v) => setCode(v.toUpperCase())}
          autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} maxLength={12} className="input input-code" required />
      </Page>
    </form>
  );
}
