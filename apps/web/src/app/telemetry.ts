/**
 * Client error telemetry (Block 16): crashes and unhandled errors reach the API logs (`client.error`), so failures
 * seen by elderly users on real phones are visible to the team. Sanitised here: no query strings, ids replaced, no
 * personal or health data, at most 20 reports per page load, duplicates dropped. Never throws.
 */
const MAX_PER_LOAD = 20;
const sent = new Set<string>();
let count = 0;

export type ClientErrorKind = "error" | "unhandledrejection" | "boundary" | "chunk";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/** Strip anything that could identify a person: ids, emails, long digit runs (phone numbers), query strings. */
export function scrub(s: string): string {
  return s.replace(UUID, ":id").replace(EMAIL, "[email]").replace(/\d{6,}/g, "[n]").replace(/\?[^\s)'"]*/g, "");
}
export function currentRoute(): string {
  return scrub((location.hash.replace(/^#/, "") || "/").split("?")[0]!).slice(0, 120);
}
/** A failed lazy import (offline or a new deployment): the fix is a reload, not a bug report. */
export function isChunkError(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? e);
  return /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(m);
}

export function reportClientError(kind: ClientErrorKind, err: unknown): void {
  try {
    const e = err as { message?: string; stack?: string } | undefined;
    const message = scrub(String(e?.message ?? err ?? "unknown")).slice(0, 300);
    const key = `${kind}|${message}`;
    if (sent.has(key) || count >= MAX_PER_LOAD) return;
    sent.add(key); count++;
    const body = {
      kind: kind === "error" && isChunkError(err) ? "chunk" : kind, message,
      stack: e?.stack ? scrub(e.stack).slice(0, 4000) : null, route: currentRoute(),
      app_version: typeof __APP_VERSION__ === "string" ? __APP_VERSION__.slice(0, 40) : null,
      user_agent: navigator.userAgent.slice(0, 300), online: navigator.onLine,
    };
    if (!navigator.onLine) return; // the error is about this device; nothing to queue for later
    void fetch("/api/v1/client-errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true })
      .catch(() => undefined);
  } catch { /* telemetry must never break the app */ }
}

let installed = false;
export function installGlobalErrorHandlers(): void {
  if (installed) return;
  installed = true;
  window.addEventListener("error", (ev) => {
    // Resource load errors (img/script) have no `error`; MediaPipe worker noise is reported by the screens themselves.
    if (ev.error) reportClientError("error", ev.error);
  });
  window.addEventListener("unhandledrejection", (ev) => reportClientError("unhandledrejection", ev.reason));
}
