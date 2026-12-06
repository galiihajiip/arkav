/**
 * M8 progress views (Block 14, ADR-0018), one data source (GET /patients/{id}/progress) for every role:
 * - patient: streak and effort achievements on Home; Progress screen with big weekly bars, the practice calendar,
 *   "first week vs this week" per exercise, achievements (offline: the device's own history);
 * - family and therapist (patient page): calendar, trend cards per module, notes, exports, alert rules;
 * - therapist list: triage badges with reasons.
 * Charts have a text summary and a table view (components/charts.tsx).
 */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { Award, Download, FileText, Flame, Save, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth, useT } from "../app/context";
import { BarChart, CalendarGrid } from "../components/charts";
import { Banner, Button, Card, ChoiceGroup, Stat, TextField } from "../components/ui";
import { exerciseTitle } from "./Home";

export type Progress = Schemas["ProgressOut"];
const MODULES = ["hand", "upper_limb", "speech", "cognition", "face", "mirror", "adl"] as const;

export function useProgress(patientId: string | null | undefined) {
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!patientId) return;
    api.GET("/api/v1/patients/{patient_id}/progress", { params: { path: { patient_id: patientId } } }).then(unwrap)
      .then((d) => { setData(d); setError(false); }).catch(() => setError(true));
  }, [patientId]);
  return { data, error };
}

/** Home: streak, active days and the newest achievement. */
export function StreakCard({ progress }: { progress: Progress }) {
  const { t } = useT();
  const latest = [...progress.achievements].filter((a) => a.earned).sort((a, b) => String(b.earned_on).localeCompare(String(a.earned_on)))[0];
  return (
    <Card title={t("prog2.streakTitle")} tone="soft">
      <div className="stats" data-testid="streak" data-streak={progress.streak}>
        <Stat label={t("prog2.streak")} value={t("prog2.days", { n: progress.streak })} hint={progress.streak ? t("prog2.streakHint") : t("prog2.streakStart")} />
        <Stat label={t("prog2.activeDays")} value={String(progress.active_days)} />
      </div>
      {latest && <p><Award aria-hidden="true" className="inline-icon" /> {t("prog2.newest")}: <strong>{t(`ach.${latest.id}` as "ach.first_session")}</strong></p>}
    </Card>
  );
}

const weekLabel = (iso: string, fmt: { date: (d: string) => string }) => fmt.date(iso).replace(/\s?\d{4}$/, "");

/** Patient Progress screen body (online). */
export function ProgressBody({ progress }: { progress: Progress }) {
  const { t, fmt, lang } = useT();
  const weeks = progress.weeks;
  const last = weeks[weeks.length - 1]!, prev = weeks[weeks.length - 2]!;
  return (
    <>
      <div className="stats">
        <Stat label={t("prog2.streak")} value={t("prog2.days", { n: progress.streak })} />
        <Stat label={t("prog2.totalReps")} value={fmt.number(progress.total_reps)} />
        <Stat label={t("prog2.activeDays")} value={String(progress.active_days)} />
      </div>
      <Card title={t("prog2.weeksTitle")}>
        <BarChart testId="weeks-chart" series={[{ key: "reps", label: t("home.reps") }]}
          data={weeks.map((w) => ({ label: weekLabel(w.week_start, fmt), values: { reps: w.reps } }))}
          summary={t("prog2.weeksSummary", { now: last.reps, before: prev.reps })} />
      </Card>
      <Card title={t("prog2.calendarTitle")}>
        <CalendarGrid days={progress.calendar} summary={t("prog2.calendarSummary", { n: progress.calendar.filter((d) => d.practised).length })} />
      </Card>
      {progress.compare.length > 0 && (
        <Card title={t("prog2.compareTitle")}>
          <BarChart testId="compare-chart" series={[{ key: "first", label: t("prog2.firstWeek") }, { key: "last", label: t("prog2.thisWeek") }]}
            data={progress.compare.map((c) => ({ label: exerciseTitle(c.exercise_slug, lang, t as never), values: { first: c.first_reps ?? 0, last: c.last_reps ?? 0 } }))}
            summary={t("prog2.compareSummary")} />
          <p className="muted">{t("prog2.compareNote")}</p>
        </Card>
      )}
      <AchievementsCard progress={progress} />
    </>
  );
}

export function AchievementsCard({ progress }: { progress: Progress }) {
  const { t, fmt } = useT();
  return (
    <Card title={t("prog2.achievements")}>
      <ul className="ach-grid" data-testid="achievements">
        {progress.achievements.map((a) => (
          <li key={a.id} className={`ach${a.earned ? " earned" : ""}`} data-earned={a.earned}>
            <Award aria-hidden="true" />
            <span><strong>{t(`ach.${a.id}` as "ach.first_session")}</strong><br />
              <span className="muted">{a.earned && a.earned_on ? t("prog2.earnedOn", { date: fmt.date(a.earned_on) }) : t(`ach.${a.id}.how` as "ach.first_session.how")}</span></span>
          </li>
        ))}
      </ul>
      <p className="muted">{t("prog2.effortNote")}</p>
    </Card>
  );
}

/** Family/therapist: calendar plus a trend card per module (this week vs last week). */
export function MemberProgress({ patientId }: { patientId: string }) {
  const { t, fmt } = useT();
  const { data } = useProgress(patientId);
  if (!data) return null;
  const w = data.weeks, cur = w[w.length - 1]!, prev = w[w.length - 2]!;
  const mods = MODULES.filter((m) => w.some((x) => (x.modules[m] ?? 0) > 0));
  return (
    <>
      <Card title={t("prog2.adherenceTitle")}>
        <p>{t("prog2.adherenceLine", { done: cur.practised_days, planned: cur.planned_days, streak: data.streak })}</p>
        <CalendarGrid days={data.calendar} summary={t("prog2.calendarSummary", { n: data.calendar.filter((d) => d.practised).length })} />
      </Card>
      {mods.length > 0 && (
        <Card title={t("prog2.trendsTitle")}>
          <ul className="trend-cards" data-testid="trend-cards">
            {mods.map((m) => {
              const a = cur.modules[m] ?? 0, b = prev.modules[m] ?? 0;
              const up = a >= b;
              return (
                <li key={m} className="trend-card">
                  <strong>{t(`module.${m}` as "module.hand")}</strong>
                  <span className="trend-num">{fmt.number(a)}</span>
                  <span className={up ? "trend-up" : "trend-down"}>
                    {up ? <TrendingUp aria-hidden="true" /> : <TrendingDown aria-hidden="true" />} {t("prog2.vsLastWeek", { n: b })}
                  </span>
                </li>
              );
            })}
          </ul>
          <BarChart stacked testId="module-chart" series={mods.map((m) => ({ key: m, label: t(`module.${m}` as "module.hand") }))}
            data={w.map((x) => ({ label: weekLabel(x.week_start, fmt), values: Object.fromEntries(mods.map((m) => [m, x.modules[m] ?? 0])) }))}
            summary={t("prog2.modulesSummary", { now: cur.reps, before: prev.reps })} />
        </Card>
      )}
      {data.compare.length > 0 && (
        <Card title={t("prog2.compareTitle")}>
          <div className="table-wrap" tabIndex={0} role="region" aria-label={t("prog2.compareTitle")}>
            <table className="table" data-testid="compare-table">
              <thead><tr><th scope="col">{t("prog2.exercise")}</th><th scope="col">{t("prog2.firstWeek")}</th><th scope="col">{t("prog2.thisWeek")}</th><th scope="col">ROM</th></tr></thead>
              <tbody>{data.compare.map((c) => (
                <tr key={c.exercise_slug}><th scope="row">{c.exercise_slug}</th><td>{c.first_reps ?? "—"}</td><td>{c.last_reps ?? "—"}</td>
                  <td>{c.first_rom != null && c.last_rom != null ? `${fmt.number(c.first_rom, 2)} → ${fmt.number(c.last_rom, 2)}` : "—"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

export function NotesCard({ patientId, canWrite }: { patientId: string; canWrite: boolean }) {
  const { t, tAny, fmt } = useT();
  const [notes, setNotes] = useState<Schemas["NoteOut"][] | null>(null);
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const load = () => api.GET("/api/v1/patients/{patient_id}/notes", { params: { path: { patient_id: patientId } } }).then(unwrap).then(setNotes).catch(() => setNotes(null));
  useEffect(() => { void load(); }, [patientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (notes === null) return null;
  async function add() {
    try {
      unwrap(await api.POST("/api/v1/patients/{patient_id}/notes", { params: { path: { patient_id: patientId } }, body: { body } }));
      setBody(""); setErr(null); void load();
    } catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  return (
    <Card title={t("notes.title")}>
      {canWrite && (
        <div className="notes-form">
          <TextField label={t("notes.add")} value={body} onChange={setBody} maxLength={2000} />
          <Button icon={Save} disabled={!body.trim()} onClick={() => void add()}>{t("notes.save")}</Button>
          {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
        </div>
      )}
      {notes.length === 0 ? <p className="muted">{t("notes.none")}</p> : (
        <ul className="list" data-testid="notes">
          {notes.map((n) => <li key={n.id} className="list-item"><span className="list-main">{n.body}</span><span className="muted">{n.author_name} · {fmt.dateTime(n.created_at as string)}</span></li>)}
        </ul>
      )}
    </Card>
  );
}

/** Exports: a report for the last 4 weeks as PDF (ID/EN), and CSV files with a documented schema. */
export function ExportsCard({ patientId }: { patientId: string }) {
  const { t, tAny } = useT();
  const [rep, setRep] = useState<Schemas["ReportOut"] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function create() {
    setErr(null);
    const end = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const start = new Date(Date.now() + 7 * 3600e3 - 27 * 864e5).toISOString().slice(0, 10);
    try {
      let r = unwrap(await api.POST("/api/v1/patients/{patient_id}/reports", { params: { path: { patient_id: patientId } }, body: { period_start: start, period_end: end } }));
      setRep(r);
      for (let k = 0; k < 30 && r.status === "pending"; k++) {
        await new Promise((res) => setTimeout(res, 1000));
        r = unwrap(await api.GET("/api/v1/reports/{report_id}", { params: { path: { report_id: r.id } } }));
        setRep(r);
      }
    } catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  const csv = (kind: string) => `/api/v1/patients/${patientId}/export.csv?kind=${kind}`;
  return (
    <Card title={t("exports.title")}>
      <p className="muted">{t("exports.lead")}</p>
      <Button icon={FileText} onClick={() => void create()} disabled={rep?.status === "pending"}>{t("exports.makeReport")}</Button>
      {rep?.status === "pending" && <p role="status">{t("exports.making")}</p>}
      {rep?.status === "failed" && <Banner tone="error">{t("errors.report_failed" as "errors.report_not_ready")}</Banner>}
      {rep?.status === "ready" && (
        <p className="actions-inline" data-testid="report-ready">
          <a className="btn" href={`/api/v1/reports/${rep.id}/pdf?lang=id`} download><Download aria-hidden="true" /> PDF (Bahasa Indonesia)</a>
          <a className="btn" href={`/api/v1/reports/${rep.id}/pdf?lang=en`} download><Download aria-hidden="true" /> PDF (English)</a>
        </p>
      )}
      {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
      <p className="actions-inline">
        {(["sessions", "reps", "symptoms"] as const).map((k) => (
          <a key={k} className="btn" href={csv(k)} download><Download aria-hidden="true" /> CSV: {t(`exports.csv.${k}`)}</a>
        ))}
      </p>
      <p className="muted">{t("exports.note")}</p>
    </Card>
  );
}

/** Alert rules and quiet hours (patient in Settings; therapist on the patient page). */
export function AlertPrefsCard({ patientId, canEdit }: { patientId: string; canEdit: boolean }) {
  const { t, tAny } = useT();
  const [p, setP] = useState<Schemas["AlertPrefsIO"] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    api.GET("/api/v1/patients/{patient_id}/alert-prefs", { params: { path: { patient_id: patientId } } }).then(unwrap).then(setP).catch(() => setP(null));
  }, [patientId]);
  if (!p) return null;
  async function save() {
    try { setP(unwrap(await api.PUT("/api/v1/patients/{patient_id}/alert-prefs", { params: { path: { patient_id: patientId } }, body: p! }))); setMsg("ok"); }
    catch (e) { setMsg(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  return (
    <Card title={t("aprefs.title")}>
      <ChoiceGroup legend={t("aprefs.inactivity")} value={p.inactivity_days ?? 3} onChange={(v) => canEdit && setP({ ...p, inactivity_days: v })}
        options={[2, 3, 5, 7].map((n) => ({ value: n, label: t("prog2.days", { n }) }))} />
      <ChoiceGroup legend={t("aprefs.drop")} value={p.drop_pct ?? 40} onChange={(v) => canEdit && setP({ ...p, drop_pct: v })}
        options={[30, 40, 50].map((n) => ({ value: n, label: `${n}%` }))} />
      <div className="reminder-form">
        <label className="field"><span className="field-label">{t("aprefs.quietStart")}</span>
          <input className="input" type="time" value={p.quiet_start ?? "21:00"} disabled={!canEdit} onChange={(e) => setP({ ...p, quiet_start: e.target.value })} /></label>
        <label className="field"><span className="field-label">{t("aprefs.quietEnd")}</span>
          <input className="input" type="time" value={p.quiet_end ?? "07:00"} disabled={!canEdit} onChange={(e) => setP({ ...p, quiet_end: e.target.value })} /></label>
      </div>
      <p className="muted">{t("aprefs.note")}</p>
      {canEdit && <Button icon={Save} onClick={() => void save()}>{t("aprefs.save")}</Button>}
      {msg === "ok" && <Banner tone="ok" live>{t("aprefs.saved")}</Banner>}
      {msg && msg !== "ok" && <Banner tone="error" live>{tAny(msg, "errors.unexpected_response")}</Banner>}
    </Card>
  );
}

/** Triage badge for the therapist's patient list. */
export function TriageBadge({ level, reasons }: { level: string; reasons: string[] }) {
  const { t } = useT();
  return (
    <span className={`triage triage-${level}`} data-testid="triage" data-level={level}>
      <Flame aria-hidden="true" /> {t(`triage.${level}` as "triage.green")}
      {reasons.length > 0 && <span className="triage-why">: {reasons.map((r) => t(`triage.r.${r}` as "triage.r.inactive")).join(", ")}</span>}
    </span>
  );
}

export function useIsTherapist() { const { user } = useAuth(); return user?.role === "therapist"; }
