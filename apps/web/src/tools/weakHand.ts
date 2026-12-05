/**
 * M13 "use your weak hand" (in the spirit of constraint-induced movement therapy, without the constraint): a short daily
 * list of everyday tasks to do with the affected hand, ticked off with a simple self-report (which hand, how hard).
 * The day's log is stored on the device and synced as a `weak_hand` assessment.
 */
export interface WeakTask { id: string; emoji: string; text: { id: string; en: string } }
export const WEAK_TASKS: readonly WeakTask[] = [
  { id: "cup", emoji: "🥤", text: { id: "Pegang gelas saat minum", en: "Hold the cup when drinking" } },
  { id: "spoon", emoji: "🥄", text: { id: "Pegang sendok saat makan (dibantu tangan lain boleh)", en: "Hold the spoon when eating (the other hand may help)" } },
  { id: "comb", emoji: "🪮", text: { id: "Menyisir rambut", en: "Comb your hair" } },
  { id: "door", emoji: "🚪", text: { id: "Membuka pintu atau laci", en: "Open a door or a drawer" } },
  { id: "wipe", emoji: "🧽", text: { id: "Mengelap meja", en: "Wipe the table" } },
  { id: "towel", emoji: "🧺", text: { id: "Melipat handuk atau baju", en: "Fold a towel or clothes" } },
  { id: "button", emoji: "👕", text: { id: "Mengancingkan baju", en: "Do up a button" } },
  { id: "phone", emoji: "📱", text: { id: "Memegang ponsel saat menelepon", en: "Hold the phone during a call" } },
  { id: "toothbrush", emoji: "🪥", text: { id: "Menggosok gigi", en: "Brush your teeth" } },
  { id: "switch", emoji: "💡", text: { id: "Menyalakan lampu", en: "Switch on a light" } },
];
export const DEFAULT_TODAY = ["cup", "comb", "door", "wipe"];

export type HandUsed = "weak" | "both" | "strong";
export type Effort = "easy" | "ok" | "hard";
export interface TaskLog { id: string; hand: HandUsed; effort: Effort; at: string }
export interface DayLog { date: string /* YYYY-MM-DD local */; chosen: string[]; done: TaskLog[] }

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function logTask(day: DayLog, id: string, hand: HandUsed, effort: Effort, now = new Date()): DayLog {
  return { ...day, done: [...day.done.filter((x) => x.id !== id), { id, hand, effort, at: now.toISOString() }] };
}

/** Share of today's chosen tasks done with the weak hand (alone = 1, with help from the other hand = 0.5). */
export function weakHandScore(day: DayLog): number {
  if (!day.chosen.length) return 0;
  const v = day.chosen.reduce((s, id) => { const x = day.done.find((d) => d.id === id); return s + (x ? (x.hand === "weak" ? 1 : x.hand === "both" ? 0.5 : 0) : 0); }, 0);
  return Math.round((v / day.chosen.length) * 100) / 100;
}

const KEY = (owner: string) => `regain.weakhand.${owner}`;
export function loadDay(owner: string, date = today()): DayLog {
  try {
    const all = JSON.parse(localStorage.getItem(KEY(owner)) ?? "{}") as Record<string, DayLog>;
    return all[date] ?? { date, chosen: [...(Object.values(all).sort((a, b) => b.date.localeCompare(a.date))[0]?.chosen ?? DEFAULT_TODAY)], done: [] };
  } catch { return { date, chosen: [...DEFAULT_TODAY], done: [] }; }
}
export function saveDay(owner: string, day: DayLog) {
  let all: Record<string, DayLog> = {};
  try { all = JSON.parse(localStorage.getItem(KEY(owner)) ?? "{}"); } catch { /* start again */ }
  all[day.date] = day;
  const keep = Object.keys(all).sort().slice(-60); // two months on the device
  localStorage.setItem(KEY(owner), JSON.stringify(Object.fromEntries(keep.map((k) => [k, all[k]]))));
}
export function history(owner: string): DayLog[] {
  try { return Object.values(JSON.parse(localStorage.getItem(KEY(owner)) ?? "{}") as Record<string, DayLog>).sort((a, b) => b.date.localeCompare(a.date)); } catch { return []; }
}
