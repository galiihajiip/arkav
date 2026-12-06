/** Storage full (IndexedDB quota). Shared by the page and the service worker; the shell shows a plain banner. */
export const STORAGE_FULL_EVENT = "regain:storage-full";
export function isQuotaError(e: unknown): boolean {
  const n = (e as { name?: string })?.name ?? "";
  return n === "QuotaExceededError" || n === "NS_ERROR_DOM_QUOTA_REACHED" || /quota/i.test(String((e as { message?: string })?.message ?? ""));
}
