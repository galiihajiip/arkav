/**
 * M13 mood & fatigue journal: emoji scales, shared with the family and therapist (symptom checks, context "daily"), and
 * fed into the programme: a tiring or painful day suggests a lighter session (fewer repetitions), never more.
 */
export const MOODS = ["😢", "🙁", "😐", "🙂", "😄"] as const;          // mood 0 … 4
export const FATIGUE = [                                                // stored on the 0–10 symptom scale
  { emoji: "💪", value: 0 }, { emoji: "🙂", value: 3 }, { emoji: "😐", value: 5 }, { emoji: "🥱", value: 7 }, { emoji: "😴", value: 10 },
] as const;
export const PAIN = [{ emoji: "🙂", value: 0 }, { emoji: "😕", value: 3 }, { emoji: "😣", value: 5 }, { emoji: "😖", value: 7 }, { emoji: "😭", value: 10 }] as const;

export interface JournalEntry { id: string; at: string; mood: number | null; fatigue: number | null; pain: number | null; note?: string }

export interface Advice { light: boolean; repsFactor: number; talk: boolean; reason: "fatigue" | "pain" | null }
/** Today's advice from the latest entry of the day (or none). */
export function adviceFor(entries: readonly JournalEntry[], now = new Date()): Advice {
  const day = now.toDateString();
  const e = [...entries].filter((x) => new Date(x.at).toDateString() === day).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!e) return { light: false, repsFactor: 1, talk: false, reason: null };
  const pain = (e.pain ?? 0) >= 7, tired = (e.fatigue ?? 0) >= 7;
  return { light: pain || tired, repsFactor: pain || tired ? 0.6 : 1, talk: e.mood !== null && e.mood <= 1, reason: pain ? "pain" : tired ? "fatigue" : null };
}
/** Apply the advice to a repetition target (at least 3). */
export const lighter = (reps: number, a: Advice) => (a.light ? Math.max(3, Math.round(reps * a.repsFactor)) : reps);

const KEY = (owner: string) => `regain.journal.${owner}`;
export function loadEntries(owner: string): JournalEntry[] {
  try { return JSON.parse(localStorage.getItem(KEY(owner)) ?? "[]") as JournalEntry[]; } catch { return []; }
}
export function addEntry(owner: string, e: JournalEntry) {
  localStorage.setItem(KEY(owner), JSON.stringify([e, ...loadEntries(owner)].slice(0, 120)));
}
