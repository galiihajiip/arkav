/** Which recovery instructions to show when the camera or microphone permission is blocked, per platform/browser. */
import type { Key } from "@regain/i18n";
import { browser, platform } from "../pwa/pwa";

export type FixKey = Extract<Key, `media.fix.${string}`>;

export function permissionFixKey(ua = navigator.userAgent, touch = navigator.maxTouchPoints): FixKey {
  const p = platform(ua, touch), b = browser(ua);
  if (p === "ios") return "media.fix.ios";
  if (p === "android") return b === "samsung" ? "media.fix.samsung" : b === "firefox" ? "media.fix.firefox" : "media.fix.android";
  if (b === "safari") return "media.fix.safari_mac";
  if (b === "firefox") return "media.fix.firefox";
  if (b === "edge") return "media.fix.edge";
  if (b === "chrome") return "media.fix.chrome";
  return "media.fix.generic";
}
