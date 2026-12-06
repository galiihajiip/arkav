/**
 * Web Push on the device (Block 14): subscribe this browser for REGAIN notices, or unsubscribe. Where it is not
 * supported (iOS Safari outside an installed web app, Firefox private windows…), the UI says so and in-app alerts
 * remain the channel.
 */
import { api, unwrap } from "@regain/api-client";

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
}

const b64ToBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function subscribe(lang: "id" | "en"): Promise<"ok" | "denied" | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  const reg = await navigator.serviceWorker.ready;
  const { public_key } = unwrap(await api.GET("/api/v1/push/key"));
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(public_key) });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  unwrap(await api.POST("/api/v1/push/subscriptions", { body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, lang } }));
  return "ok";
}

export async function unsubscribe(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await api.DELETE("/api/v1/push/subscriptions", { params: { query: { endpoint: sub.endpoint } } }).catch(() => undefined);
  await sub.unsubscribe();
}
