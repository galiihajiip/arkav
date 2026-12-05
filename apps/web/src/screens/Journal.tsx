/**
 * M13 mood & fatigue journal: three emoji scales and an optional note, shared with the family and therapist (symptom
 * check, context "daily") and fed into the programme (a tiring or painful day → a lighter session). Three low-mood days
 * in a row raise a gentle alert for the family and therapist (server rule), never a diagnosis.
 */
import { Save } from "lucide-react";
import { useState } from "react";
import { useAuth, useT } from "../app/context";
import { Banner, Button, Card, Page, TextField } from "../components/ui";
import { enqueue } from "../offline/outbox";
import { addEntry, adviceFor, FATIGUE, loadEntries, MOODS, PAIN, type JournalEntry } from "../tools/journal";

function EmojiScale({ legend, options, value, onChange, name }: {
  legend: string; name: string; options: { emoji: string; value: number; label: string }[]; value: number | null; onChange: (v: number) => void;
}) {
  return (
    <fieldset className="emoji-scale" role="radiogroup" aria-label={legend}>
      <legend className="field-label">{legend}</legend>
      <div className="emoji-scale-row">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={`emoji-choice${value === o.value ? " selected" : ""}`}
            onClick={() => onChange(o.value)} data-testid={`${name}-${o.value}`}>
            <span className="emoji-big" aria-hidden="true">{o.emoji}</span><span className="emoji-label">{o.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function JournalScreen() {
  const { t, fmt } = useT();
  const { user, consents } = useAuth();
  const owner = user?.id ?? "guest";
  const [mood, setMood] = useState<number | null>(null);
  const [fatigue, setFatigue] = useState<number | null>(null);
  const [pain, setPain] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<JournalEntry[]>(() => loadEntries(owner));
  const [saved, setSaved] = useState<"queued" | "local" | null>(null);
  const advice = adviceFor(entries);

  function save() {
    const e: JournalEntry = { id: crypto.randomUUID(), at: new Date().toISOString(), mood, fatigue, pain, note: note.trim() || undefined };
    addEntry(owner, e); setEntries(loadEntries(owner));
    const sync = user?.role === "patient" && consents.cloud_sync === true;
    if (sync) {
      void enqueue(user.id, { symptom_checks: [{ id: e.id, context: "daily", mood, fatigue, pain, note: e.note ?? null, recorded_at: e.at }] }).catch(() => undefined);
    }
    setSaved(sync ? "queued" : "local");
    setMood(null); setFatigue(null); setPain(null); setNote("");
  }

  return (
    <Page title={t("journal.title")} lead={t("journal.lead")}
      primary={<Button variant="primary" block icon={Save} disabled={mood === null && fatigue === null && pain === null} onClick={save}>{t("journal.save")}</Button>}>
      {saved === "queued" && <Banner tone="ok" live>{t("journal.savedShared")}</Banner>}
      {saved === "local" && <Banner tone="info" live>{t("journal.savedLocal")}</Banner>}
      {advice.light && <Banner tone="info" title={t("journal.lightTitle")} live>{t(advice.reason === "pain" ? "journal.lightPain" : "journal.lightTired")}</Banner>}
      {advice.talk && <Banner tone="info" title={t("journal.talkTitle")}>{t("journal.talk")}</Banner>}
      <EmojiScale legend={t("journal.mood")} name="mood" value={mood} onChange={setMood}
        options={MOODS.map((e, i) => ({ emoji: e, value: i, label: t(`journal.mood.${i}` as "journal.mood.0") }))} />
      <EmojiScale legend={t("journal.fatigue")} name="fatigue" value={fatigue} onChange={setFatigue}
        options={FATIGUE.map((f, i) => ({ emoji: f.emoji, value: f.value, label: t(`journal.fatigue.${i}` as "journal.fatigue.0") }))} />
      <EmojiScale legend={t("journal.pain")} name="pain" value={pain} onChange={setPain}
        options={PAIN.map((f, i) => ({ emoji: f.emoji, value: f.value, label: t(`journal.pain.${i}` as "journal.pain.0") }))} />
      <TextField label={t("journal.note")} hint={t("journal.noteHint")} value={note} onChange={setNote} maxLength={500} />
      {entries.length > 0 && (
        <Card title={t("journal.recent")}>
          <ul className="list" data-testid="journal-list">
            {entries.slice(0, 7).map((e) => (
              <li key={e.id} className="list-item">
                <span className="list-main">{fmt.dateTime(e.at)}</span>
                <span aria-label={t("journal.entryLabel", { mood: e.mood === null ? "—" : t(`journal.mood.${e.mood}` as "journal.mood.0") })}>
                  {e.mood !== null ? MOODS[e.mood] : "·"} {e.fatigue !== null ? FATIGUE.find((f) => f.value === e.fatigue)?.emoji : ""} {e.pain !== null ? PAIN.find((f) => f.value === e.pain)?.emoji : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="muted">{t("journal.note2")}</p>
    </Page>
  );
}
