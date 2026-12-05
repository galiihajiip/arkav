/** Service-worker registration, update prompt state, install prompt capture and platform detection. */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

interface BeforeInstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

export type Platform = "ios" | "android" | "desktop";
export function platform(ua = navigator.userAgent, maxTouch = navigator.maxTouchPoints): Platform {
  // iPadOS 13+ reports a Mac user agent; touch points give it away.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouch > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}
export type Browser = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "other";
export function browser(ua = navigator.userAgent): Browser {
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox|FxiOS/.test(ua)) return "firefox";
  if (/Chrome|CriOS|Chromium/.test(ua)) return "chrome";
  if (/Safari/.test(ua)) return "safari";
  return "other";
}
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

interface PwaCtx {
  needRefresh: boolean;
  offlineReady: boolean;
  update: () => void;
  dismissUpdate: () => void;
  canInstall: boolean;      // Chromium install prompt available
  install: () => Promise<void>;
  installed: boolean;
}
const Ctx = createContext<PwaCtx | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady], updateServiceWorker } = useRegisterSW({
    onRegisterError: (e) => console.warn("service worker registration failed", e),
  });
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  const value = useMemo<PwaCtx>(() => ({
    needRefresh, offlineReady,
    update: () => void updateServiceWorker(true),
    dismissUpdate: () => setNeedRefresh(false),
    canInstall: deferred !== null,
    install: async () => { if (!deferred) return; await deferred.prompt(); await deferred.userChoice; setDeferred(null); },
    installed,
  }), [needRefresh, offlineReady, updateServiceWorker, setNeedRefresh, deferred, installed]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePwa(): PwaCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePwa outside PwaProvider");
  return c;
}

/** Network status for the offline banner. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}
