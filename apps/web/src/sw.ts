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
