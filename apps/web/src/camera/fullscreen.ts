/**
 * Fullscreen for the camera stage. The Fullscreen API exists on desktop and Android; iPhone Safari only allows it for
 * <video>, so there the stage is already edge-to-edge (position: fixed, 100dvh) and, when installed to the home
 * screen, the browser chrome is gone too. Orientation lock only works in fullscreen on Android; failures are ignored.
 */
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };

export function fullscreenSupported(): boolean {
  const el = document.documentElement as FsEl;
  return typeof el.requestFullscreen === "function" || typeof el.webkitRequestFullscreen === "function";
}

/** Must be called from a user gesture. Resolves to true when real fullscreen was entered. */
export async function enterFullscreen(el: HTMLElement | null, orientation?: "portrait" | "landscape"): Promise<boolean> {
  if (!el) return false;
  const e = el as FsEl;
  try {
    if (e.requestFullscreen) await e.requestFullscreen({ navigationUI: "hide" });
    else if (e.webkitRequestFullscreen) await e.webkitRequestFullscreen();
    else return false;
  } catch { return false; }
  if (orientation) {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.(orientation).catch(() => undefined);
  }
  return true;
}

export async function exitFullscreen(): Promise<void> {
  const d = document as FsDoc;
  try {
    screen.orientation?.unlock?.();
    if (d.fullscreenElement) await d.exitFullscreen();
    else if (d.webkitFullscreenElement) await d.webkitExitFullscreen?.();
  } catch { /* already out */ }
}
