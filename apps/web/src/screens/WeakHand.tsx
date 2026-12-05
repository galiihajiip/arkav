/**
 * M13 "use your weak hand": today's everyday tasks for the affected hand, ticked off with a simple self-report (which
 * hand, how hard), local reminders, and a log synced for the therapist (assessment kind weak_hand).
 */
import { Bell, Check, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth, useT } from "../app/context";
import { Banner, Button, Card, ChoiceGroup, Page, Stat, Toggle } from "../components/ui";
import { enqueue } from "../offline/outbox";
import { loadMine, notify, saveMine, scheduleToday, type Reminder } from "../tools/reminders";
import { history, loadDay, logTask, saveDay, WEAK_TASKS, weakHandScore, type DayLog, type Effort, type HandUsed } from "../tools/weakHand";

export function WeakHandScreen() {
  const { t, lang, fmt } = useT();
  const { user, patient, consents } = useAuth();
  const owner = user?.id ?? "guest";
  const side = patient?.profile.affected_side === "left" ? "left" : patient?.profile.affected_side === "right" ? "right" : null;
  const [day, setDay] = useState<DayLog>(() => loadDay(owner));
  const [open, setOpen] = useState<string | null>(null);
  const [hand, setHand] = useState<HandUsed>("weak");
  const [effort, setEffort] = useState<Effort>("ok");
  const [choosing, setChoosing] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>(() => loadMine(owner).filter((r) => r.kind === "weak_hand"));
  const [perm, setPerm] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  const score = weakHandScore(day);
  const past = history(owner).filter((d) => d.date !== day.date).slice(0, 6);

  useEffect(() => scheduleToday(reminders, () => void notify(t("weak.title"), t("weak.reminderBody"))), [reminders, t]);

  function persist(next: DayLog) {
    setDay(next); saveDay(owner, next);
    if (user?.role === "patient" && consents.cloud_sync) {
      void enqueue(user.id, { assessments: [{ id: crypto.randomUUID(), kind: "weak_hand", data: { date: next.date, chosen: next.chosen, done: next.done, side },
        summary_score: weakHandScore(next), recorded_at: new Date().toISOString() }] }).catch(() => undefined);
    }
  }
  function setReminderOn(on: boolean) {
    const others = loadMine(owner).filter((r) => r.kind !== "weak_hand");
    const mine: Reminder[] = on ? [{ id: "weak_hand", kind: "weak_hand", times: ["10:00", "15:00"], by: "me" }] : [];
    saveMine(owner, [...others, ...mine]); setReminders(mine);
  }
  const sideWord = side ? t(`weak.side.${side}`) : t("weak.side.unknown");

  return (
    <Page title={t("weak.title")} lead={t("weak.lead", { side: sideWord })}>
      <div className="stats">
        <Stat label={t("weak.todayScore")} value={fmt.percent(score)} hint={t("weak.scoreHint")} />
        <Stat label={t("weak.doneCount")} value={`${day.done.filter((d) => day.chosen.includes(d.id)).length} / ${day.chosen.length}`} />
      </div>
      <Card title={t("weak.today")} actions={<Button icon={ListChecks} onClick={() => setChoosing(!choosing)}>{t(choosing ? "weak.chooseDone" : "weak.choose")}</Button>}>
        {choosing ? (
          <div className="weak-choose">
            {WEAK_TASKS.map((w) => (
              <Toggle key={w.id} label={`${w.emoji} ${w.text[lang]}`} checked={day.chosen.includes(w.id)}
                onChange={(on) => persist({ ...day, chosen: on ? [...day.chosen, w.id] : day.chosen.filter((x) => x !== w.id) })} />
            ))}
          </div>
        ) : (
          <ul className="list" data-testid="weak-list">
            {day.chosen.map((id) => {
              const w = WEAK_TASKS.find((x) => x.id === id);
              if (!w) return null;
              const log = day.done.find((d) => d.id === id);
              return (
                <li key={id} className="list-item weak-item">
                  <span className="list-main"><span className="weak-emoji" aria-hidden="true">{w.emoji}</span> {w.text[lang]}
                    {log && <><br /><span className="status-ok"><Check aria-hidden="true" className="inline-icon" /> {t(`weak.hand.${log.hand}`)} · {t(`weak.effort.${log.effort}`)}</span></>}
                  </span>
                  <Button onClick={() => { setOpen(open === id ? null : id); setHand(log?.hand ?? "weak"); setEffort(log?.effort ?? "ok"); }}>{t(log ? "weak.change" : "weak.didIt")}</Button>
                  {open === id && (
                    <div className="weak-log">
                      <ChoiceGroup legend={t("weak.whichHand")} value={hand} onChange={setHand} options={[
                        { value: "weak", label: t("weak.hand.weak", { side: sideWord }) }, { value: "both", label: t("weak.hand.both") }, { value: "strong", label: t("weak.hand.strong") },
                      ]} />
                      <ChoiceGroup legend={t("weak.howHard")} value={effort} onChange={setEffort} options={[
                        { value: "easy", label: t("weak.effort.easy") }, { value: "ok", label: t("weak.effort.ok") }, { value: "hard", label: t("weak.effort.hard") },
                      ]} />
                      <Button variant="primary" icon={Check} onClick={() => { persist(logTask(day, id, hand, effort)); setOpen(null); }}>{t("weak.save")}</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card title={t("weak.remindersTitle")} tone="soft">
        <Toggle label={t("weak.reminders")} description={t("weak.remindersDesc")} checked={reminders.length > 0} onChange={setReminderOn} />
        {perm === "default" && <Button icon={Bell} onClick={() => void Notification.requestPermission().then(setPerm)}>{t("rem.allow")}</Button>}
        {perm === "denied" && <Banner tone="info">{t("rem.denied")}</Banner>}
        {perm === "unsupported" && <Banner tone="info">{t("rem.unsupported")}</Banner>}
        <p className="muted">{t("rem.localNote")}</p>
      </Card>
      {past.length > 0 && (
        <Card title={t("weak.past")}>
          <ul className="list">{past.map((d) => <li key={d.date} className="list-item"><span className="list-main">{fmt.date(d.date)}</span><span>{fmt.percent(weakHandScore(d))}</span></li>)}</ul>
        </Card>
      )}
      <p className="muted">{t("weak.note")}</p>
    </Page>
  );
}
