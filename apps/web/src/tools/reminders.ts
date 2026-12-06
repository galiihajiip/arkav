/**
 * M13 reminders ("use your weak hand", journal, and the therapist's swallowing / walking reminders). Honest scope: these
 * are *local* reminders. While the app is open (or installed and running) a notification is shown at the set time; when
 * the app is opened later, missed reminders of the day appear as a banner. There is no push server yet, so a closed
 * app cannot wake the phone (docs/progress/BLOCK_12B.md).
 */
export type ReminderKind = "weak_hand" | "journal" | "swallow" | "walk" | "exercise";
export interface Reminder { id: string; kind: ReminderKind; times: string[] /* "HH:MM" local */; text?: string; by?: "therapist" | "me" }

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const validTime = (s: string) => HHMM.test(s);
const at = (day: Date, hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); const d = new Date(day); d.setHours(h!, m!, 0, 0); return d; };

/** Today's reminder times still ahead of `now`, soonest first. */
export function upcoming(rs: readonly Reminder[], now: Date): { r: Reminder; at: Date }[] {
  return rs.flatMap((r) => r.times.filter(validTime).map((t) => ({ r, at: at(now, t) }))).filter((x) => x.at > now).sort((a, b) => +a.at - +b.at);
}

/** Reminders whose time today passed after `lastSeen` (e.g. while the app was closed). */
export function missed(rs: readonly Reminder[], lastSeen: Date | null, now: Date): { r: Reminder; at: Date }[] {
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const since = lastSeen && lastSeen > startOfDay ? lastSeen : startOfDay;
  return rs.flatMap((r) => r.times.filter(validTime).map((t) => ({ r, at: at(now, t) }))).filter((x) => x.at > since && x.at <= now).sort((a, b) => +a.at - +b.at);
}

const KEY = (owner: string) => `regain.reminders.${owner}`;
const SEEN = (owner: string) => `regain.reminders.seen.${owner}`;
export function loadMine(owner: string): Reminder[] {
  try { return (JSON.parse(localStorage.getItem(KEY(owner)) ?? "[]") as Reminder[]).filter((r) => Array.isArray(r.times)); } catch { return []; }
}
export function saveMine(owner: string, rs: Reminder[]) { localStorage.setItem(KEY(owner), JSON.stringify(rs)); }
export function lastSeen(owner: string): Date | null { const v = localStorage.getItem(SEEN(owner)); return v ? new Date(v) : null; }
export function markSeen(owner: string, now = new Date()) { localStorage.setItem(SEEN(owner), now.toISOString()); }

/** Show a system notification (through the service worker when there is one), or nothing if not allowed. */
export async function notify(title: string, body: string): Promise<boolean> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: `regain-${title}` });
    else new Notification(title, { body });
    return true;
  } catch { return false; }
}

/** Fire today's remaining reminders while the app stays open. Returns a cancel function. */
export function scheduleToday(rs: readonly Reminder[], fire: (r: Reminder) => void, now = new Date()): () => void {
  const timers = upcoming(rs, now).map(({ r, at }) => setTimeout(() => fire(r), Math.min(2 ** 31 - 1, +at - +now)));
  return () => timers.forEach(clearTimeout);
}
