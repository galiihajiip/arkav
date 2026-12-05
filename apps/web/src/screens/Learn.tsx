/**
 * M13 swallowing and walking: education and reminders only. There is deliberately no camera or microphone scoring here:
 * choking and falls are serious risks that need a professional assessment (docs/08_SAFETY_PRIVACY_ETHICS.md).
 * The therapist sets reminders on the patient page (TherapistRemindersCard); they are stored in the patient's profile
 * and shown here as local reminders.
 */
import { api, unwrap } from "@regain/api-client";
import { Bell, Footprints, Plus, Soup, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth, useT } from "../app/context";
import { Banner, Button, Card, Page } from "../components/ui";
import { notify, scheduleToday, validTime, type Reminder } from "../tools/reminders";

const SWALLOW_TIPS = 6, WALK_TIPS = 6;

export function remindersOf(extra: unknown): Reminder[] {
  const r = (extra as { reminders?: Reminder[] } | undefined)?.reminders;
  return Array.isArray(r) ? r.filter((x) => x && Array.isArray(x.times)) : [];
}

export function LearnScreen() {
  const { t } = useT();
  const { patient } = useAuth();
  const reminders = remindersOf(patient?.profile.extra);
  const [perm, setPerm] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  useEffect(() => scheduleToday(reminders, (r) => void notify(t(`learn.kind.${r.kind}` as "learn.kind.swallow"), r.text ?? t("learn.reminderBody"))), [reminders, t]);
  return (
    <Page title={t("learn.title")} lead={t("learn.lead")}>
      <Banner tone="warning" title={t("learn.noScoringTitle")}>{t("learn.noScoring")}</Banner>
      <Card title={t("learn.swallowTitle")} actions={<Soup aria-hidden="true" />}>
        <ul className="tips">{Array.from({ length: SWALLOW_TIPS }, (_, i) => <li key={i}>{t(`learn.swallow.${i}` as "learn.swallow.0")}</li>)}</ul>
        <Banner tone="error" title={t("learn.swallowDangerTitle")}>{t("learn.swallowDanger")}</Banner>
      </Card>
      <Card title={t("learn.walkTitle")} actions={<Footprints aria-hidden="true" />}>
        <ul className="tips">{Array.from({ length: WALK_TIPS }, (_, i) => <li key={i}>{t(`learn.walk.${i}` as "learn.walk.0")}</li>)}</ul>
        <Banner tone="error" title={t("learn.walkDangerTitle")}>{t("learn.walkDanger")}</Banner>
      </Card>
      <Card title={t("learn.remindersTitle")} tone="soft">
        {reminders.length === 0 ? <p className="muted">{t("learn.noReminders")}</p> : (
          <ul className="list" data-testid="learn-reminders">
            {reminders.map((r) => <li key={r.id} className="list-item"><span className="list-main">{t(`learn.kind.${r.kind}` as "learn.kind.swallow")}{r.text ? `: ${r.text}` : ""}</span><span>{r.times.join(", ")}</span></li>)}
          </ul>
        )}
        {perm === "default" && reminders.length > 0 && <Button icon={Bell} onClick={() => void Notification.requestPermission().then(setPerm)}>{t("rem.allow")}</Button>}
        <p className="muted">{t("rem.localNote")}</p>
      </Card>
      <p className="muted">{t("learn.source")}</p>
    </Page>
  );
}

/** Therapist: set swallowing / walking / exercise reminders for the patient (stored in the patient's profile). */
export function TherapistRemindersCard({ patientId, extra, onSaved }: { patientId: string; extra: unknown; onSaved?: () => void }) {
  const { t } = useT();
  const [list, setList] = useState<Reminder[]>(() => remindersOf(extra));
  const [kind, setKind] = useState<Reminder["kind"]>("swallow");
  const [time, setTime] = useState("08:00");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<"saved" | "error" | null>(null);
  async function save(next: Reminder[]) {
    try {
      unwrap(await api.PATCH("/api/v1/patients/{patient_id}/profile", { params: { path: { patient_id: patientId } }, body: { extra: { reminders: next } } }));
      setList(next); setMsg("saved"); onSaved?.();
    } catch { setMsg("error"); }
  }
  return (
    <Card title={t("learn.therapistTitle")}>
      <p className="muted">{t("learn.therapistLead")}</p>
      {list.length > 0 && (
        <ul className="list" data-testid="therapist-reminders">
          {list.map((r) => (
            <li key={r.id} className="list-item">
              <span className="list-main">{t(`learn.kind.${r.kind}` as "learn.kind.swallow")}{r.text ? `: ${r.text}` : ""} · {r.times.join(", ")}</span>
              <Button icon={Trash2} onClick={() => void save(list.filter((x) => x.id !== r.id))} aria-label={t("learn.remove")}>{t("learn.remove")}</Button>
            </li>
          ))}
        </ul>
      )}
      <div className="reminder-form">
        <label className="field"><span className="field-label">{t("learn.kindLabel")}</span>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as Reminder["kind"])}>
            {(["swallow", "walk", "exercise"] as const).map((k) => <option key={k} value={k}>{t(`learn.kind.${k}`)}</option>)}
          </select>
        </label>
        <label className="field"><span className="field-label">{t("learn.time")}</span>
          <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="field"><span className="field-label">{t("learn.text")}</span>
          <input className="input" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} />
        </label>
        <Button icon={Plus} disabled={!validTime(time)} onClick={() => void save([...list, { id: crypto.randomUUID().slice(0, 8), kind, times: [time], text: text.trim() || undefined, by: "therapist" as const }].slice(0, 12))}>
          {t("learn.add")}
        </Button>
      </div>
      {msg === "saved" && <Banner tone="ok" live>{t("learn.saved")}</Banner>}
      {msg === "error" && <Banner tone="error" live>{t("errors.unexpected_response")}</Banner>}
    </Card>
  );
}
