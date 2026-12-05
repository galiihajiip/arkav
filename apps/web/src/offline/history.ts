/** Practice history kept on the device: shown on Home/Progress even offline or without an account. */
import { all, put, STORES } from "./db";

export interface LocalSession {
  id: string;
  startedAt: string;
  endedAt: string;
  exercise: string;
  side: string;
  reps: number;
  partials: number;
  target: number;
  synced: "queued" | "local_only"; // local_only: guest or no cloud consent
}

export const addHistory = (s: LocalSession) => put<LocalSession>(STORES.history, s);
export async function recentHistory(limit = 50): Promise<LocalSession[]> {
  const items = await all<LocalSession>(STORES.history);
  return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
}
