/**
 * Offline outbox: practice recorded on the device waits here until the server confirms it (ADR-0009, ADR-0010).
 * Flushed by the page (start, back online, after each exercise) and by the service worker's Background Sync where
 * the browser supports it (Chromium). The server is idempotent, so a double send is harmless.
 */
import type { Schemas } from "@regain/api-client";
import { all, count, del, put, STORES } from "./db";
import { isQuotaError, STORAGE_FULL_EVENT } from "./storage";

export type SyncBody = Schemas["SyncIn"];
export interface OutboxItem {
  id: string;            // = session id (or a uuid for non-session batches)
  patientId: string;
  body: SyncBody;
  createdAt: string;
  attempts: number;
  lastError: string | null; // ErrorCode of the last failure (shown to the user)
  failed?: boolean;          // permanently refused by the server (e.g. validation): kept for support, not retried
}

export const SYNC_TAG = "regain-outbox";
export const OUTBOX_EVENT = "regain:outbox";        // the list changed (reload counts)
export const OUTBOX_ADDED_EVENT = "regain:outbox-added"; // something new to send (flush now if online)

function notify(type: string = OUTBOX_EVENT) {
  // `window` in the page, the worker global in the service worker (where nobody listens: harmless).
  (globalThis as unknown as EventTarget).dispatchEvent?.(new Event(type));
}

export async function enqueue(patientId: string, body: SyncBody, id: string = crypto.randomUUID()): Promise<void> {
  try {
    await put<OutboxItem>(STORES.outbox, { id, patientId, body, createdAt: new Date().toISOString(), attempts: 0, lastError: null });
  } catch (e) {
    // Device storage full: tell the person in plain words (the shell shows a banner), and let the caller know.
    if (isQuotaError(e)) (globalThis as unknown as EventTarget).dispatchEvent?.(new Event(STORAGE_FULL_EVENT));
    throw e;
  }
  notify();
  notify(OUTBOX_ADDED_EVENT);
  // Ask the browser to deliver it even if the app is closed (Background Sync API; no-op elsewhere).
  try {
    const reg = await (navigator as { serviceWorker?: ServiceWorkerContainer }).serviceWorker?.ready;
    await (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })?.sync?.register(SYNC_TAG);
  } catch { /* unsupported (Safari/Firefox): the page flushes instead */ }
}

export async function pending(): Promise<OutboxItem[]> {
  return (await all<OutboxItem>(STORES.outbox)).filter((i) => !i.failed);
}
export const pendingCount = async () => (await pending()).length;
export const totalCount = () => count(STORES.outbox);

let flushing: Promise<FlushResult> | null = null;
let again = false;
export interface FlushResult { sent: number; left: number; error: string | null }

/**
 * Send every pending item. Works in the page and the service worker (plain fetch, same-origin cookie).
 * Retryable failures (offline, 429, 5xx, 401/403) keep the item; permanent ones (other 4xx) mark it failed.
 * Calls made while a flush is running schedule one more pass, so items added meanwhile are not left behind.
 */
export function flush(fetchImpl: typeof fetch = fetch): Promise<FlushResult> {
  if (flushing) { again = true; return flushing; }
  flushing = (async () => {
    let sent = 0;
    let error: string | null = null;
    do {
      again = false;
      for (const item of await pending()) {
        const r = await sendOne(item, fetchImpl);
        if (r === "sent") { sent++; continue; }
        error = r.code;
        if (!r.permanent) { again = false; break; } // offline / server trouble: stop, retry later in order
      }
    } while (again && !error);
    const left = await pendingCount();
    notify();
    return { sent, left, error };
  })().finally(() => { flushing = null; });
  return flushing;
}

async function sendOne(item: OutboxItem, fetchImpl: typeof fetch): Promise<"sent" | { code: string; permanent: boolean }> {
  let status = 0;
  let code = "network_error";
  try {
    const r = await fetchImpl(`/api/v1/patients/${item.patientId}/sync`, {
      method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(item.body),
    });
    status = r.status;
    if (r.ok) {
      const out = (await r.json()) as Schemas["SyncOut"];
      const rejected = out.results.filter((x) => x.status === "rejected");
      if (rejected.length) console.warn("sync: some records were refused", rejected);
      await del(STORES.outbox, item.id);
      return "sent";
    }
    code = ((await r.json().catch(() => null)) as Schemas["ErrorBody"] | null)?.error?.code ?? "unexpected_response";
  } catch { /* network */ }
  const permanent = status >= 400 && status < 500 && ![401, 403, 408, 429].includes(status);
  await put<OutboxItem>(STORES.outbox, { ...item, attempts: item.attempts + 1, lastError: code, failed: permanent || undefined });
  return { code, permanent };
}
