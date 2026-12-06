/// <reference lib="webworker" />
/**
 * REGAIN service worker (vite-plugin-pwa injectManifest).
 * - Precaches the app shell; navigations fall back to it offline.
 * - MediaPipe runtime + models, Whisper + ONNX Runtime (speech): cache-first after first use (works offline afterwards).
 * - API: network only (never serve stale health data).
 * - Background Sync: delivers the offline outbox when connectivity returns, even if the app is closed (Chromium).
 * - Updates wait for the user ("Perbarui"): never interrupt an exercise.
 */
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { ExpirationPlugin } from "workbox-expiration";
import { RangeRequestsPlugin } from "workbox-range-requests";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkOnly } from "workbox-strategies";
import { flush, SYNC_TAG } from "./offline/outbox";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), {
  denylist: [/^\/api\//, /^\/health/, /^\/ready/],
}));
registerRoute(({ url }) => url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/ready",
  new NetworkOnly());
registerRoute(
  ({ url }) => url.pathname.startsWith("/mediapipe/") || url.pathname.startsWith("/models/") || url.pathname.startsWith("/ort/"),
  new CacheFirst({
    cacheName: "regain-ai-models",
    plugins: [new CacheableResponsePlugin({ statuses: [0, 200] }), new ExpirationPlugin({ maxEntries: 20 })],
  }),
);

// Action-observation example videos (M6): cached the first time they are watched, so practice works offline after.
// Range requests are answered from the cached full file (Safari asks for byte ranges when playing video).
registerRoute(
  ({ url }) => url.pathname.startsWith("/aot/") || url.pathname.startsWith("/exemplars/"),
  new CacheFirst({
    cacheName: "regain-exemplars",
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new RangeRequestsPlugin(), new ExpirationPlugin({ maxEntries: 40 })],
  }),
);

self.addEventListener("message", (e) => {
  if ((e.data as { type?: string })?.type === "SKIP_WAITING") void self.skipWaiting();
});

type SyncEvent = ExtendableEvent & { tag: string; lastChance?: boolean };
self.addEventListener("sync", ((e: SyncEvent) => {
  if (e.tag !== SYNC_TAG) return;
  e.waitUntil(flush().then((r) => {
    if (r.left > 0 && r.error && !e.lastChance) throw new Error(`outbox: ${r.left} left (${r.error})`); // browser retries
  }));
}) as EventListener);

// Web Push (Block 14): a generic notice (no health details on the lock screen); tapping it opens the app.
self.addEventListener("push", (e: PushEvent) => {
  let d: { title?: string; body?: string; url?: string; tag?: string } = {};
  try { d = e.data?.json() ?? {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title ?? "REGAIN", {
    body: d.body ?? "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: d.tag, data: { url: d.url ?? "/#/" },
  }));
});
self.addEventListener("notificationclick", (e: NotificationEvent) => {
  e.notification.close();
  const url = (e.notification.data as { url?: string } | undefined)?.url ?? "/#/";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = wins[0] as WindowClient | undefined;
    if (w) { await w.focus(); await w.navigate(url).catch(() => undefined); } else await self.clients.openWindow(url);
  })());
});
