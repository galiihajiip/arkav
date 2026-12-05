import { useCallback, useEffect, useState } from "react";
import { useOnline } from "../pwa/pwa";
import { flush, OUTBOX_ADDED_EVENT, OUTBOX_EVENT, pending, type OutboxItem } from "./outbox";

/** Pending uploads, auto-flushed on start, when back online, and when the app becomes visible. */
export function useOutbox(enabled: boolean) {
  const online = useOnline();
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setItems(await pending()); } catch { setItems([]); }
  }, []);
  const send = useCallback(async () => {
    if (!enabled) return;
    try {
      const r = await flush();
      setLastError(r.left ? r.error : null);
    } catch (e) { console.warn("outbox flush failed", e); }
    await reload();
  }, [enabled, reload]);
  useEffect(() => {
    void reload();
    const on = () => void reload();
    window.addEventListener(OUTBOX_EVENT, on);
    return () => window.removeEventListener(OUTBOX_EVENT, on);
  }, [reload]);
  useEffect(() => { if (online) void send(); }, [online, send]);
  useEffect(() => {
    const onAdded = () => { if (navigator.onLine) void send(); };
    window.addEventListener(OUTBOX_ADDED_EVENT, onAdded);
    return () => window.removeEventListener(OUTBOX_ADDED_EVENT, onAdded);
  }, [send]);
  useEffect(() => {
    const onVis = () => { if (!document.hidden && navigator.onLine) void send(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [send]);
  return { count: items.length, items, lastError, send };
}
