/** User preferences: stored on the device (works without an account) and synced to the profile when signed in. */
import type { TextScale } from "@regain/ui-tokens";

export type ThemePref = "system" | "light" | "dark" | "contrast";
export type LangPref = "auto" | "id" | "en";
export type ControlsSide = "auto" | "left" | "right";

export interface Prefs {
  lang: LangPref;
  textAuto: boolean;
  textScale: TextScale;
  theme: ThemePref;
  voice: boolean;          // spoken instructions
  voiceCommands: boolean;  // listen for commands during exercises
  controlsSide: ControlsSide;
  cameraId: string | null; // device-specific: never synced
}

export const DEFAULT_PREFS: Prefs = {
  lang: "auto", textAuto: true, textScale: 1, theme: "system", voice: true, voiceCommands: false, controlsSide: "auto",
  cameraId: null,
};

const KEY = "regain.prefs";

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch { /* corrupted: fall back to defaults */ }
  // Migrate Block 04/07 keys.
  const p = { ...DEFAULT_PREFS };
  const lang = localStorage.getItem("regain.lang");
  if (lang === "id" || lang === "en") p.lang = lang;
  const theme = localStorage.getItem("regain.theme");
  if (theme === "light" || theme === "dark" || theme === "contrast" || theme === "system") p.theme = theme;
  const scale = Number(localStorage.getItem("regain.scale"));
  if ([0.9, 1, 1.2, 1.4, 1.6].includes(scale)) { p.textScale = scale as TextScale; p.textAuto = false; }
  if (localStorage.getItem("regain.voice") === "off") p.voice = false;
  return p;
}

export function savePrefs(p: Prefs): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode / quota: keep in memory */ }
}

/** "Auto" text size: the browser/OS setting already scales `rem`; small high-density phones get one notch more. */
export function autoTextScale(width = window.innerWidth, dpr = window.devicePixelRatio || 1): number {
  return width < 400 && dpr >= 2 ? 1.1 : 1;
}

/** Big controls go toward the unaffected hand: right side affected → controls on the left. Default right-handed. */
export function effectiveHand(pref: ControlsSide, affectedSide?: string | null): "left" | "right" {
  if (pref === "left" || pref === "right") return pref;
  return affectedSide === "right" ? "left" : "right";
}

type ServerPrefs = { lang?: string | null; text_scale?: number | null; text_auto?: boolean | null; theme?: string | null;
  voice?: boolean | null; voice_commands?: boolean | null; controls_side?: string | null };

export function toServer(p: Prefs): { lang: LangPref; text_scale: number; text_auto: boolean; theme: ThemePref; voice: boolean;
  voice_commands: boolean; controls_side: ControlsSide } {
  return { lang: p.lang, text_scale: p.textScale, text_auto: p.textAuto, theme: p.theme, voice: p.voice,
    voice_commands: p.voiceCommands, controls_side: p.controlsSide };
}

export function fromServer(s: ServerPrefs, local: Prefs): Prefs {
  return {
    ...local,
    lang: (s.lang as LangPref) ?? local.lang,
    textScale: (s.text_scale as TextScale) ?? local.textScale,
    textAuto: s.text_auto ?? local.textAuto,
    theme: (s.theme as ThemePref) ?? local.theme,
    voice: s.voice ?? local.voice,
    voiceCommands: s.voice_commands ?? local.voiceCommands,
    controlsSide: (s.controls_side as ControlsSide) ?? local.controlsSide,
  };
}

/**
 * Put theme, text size, language and hand on <html>. Called once before React renders (main.tsx) so the first paint
 * already has the right theme and size (no flash of the wrong colours), then on every change.
 */
export function applyToDocument(p: Prefs, lang: string, hand: "left" | "right", root: HTMLElement = document.documentElement): void {
  root.lang = lang;
  root.dataset.theme = p.theme;
  root.dataset.hand = hand;
  root.style.setProperty("--text-scale", String(p.textAuto ? autoTextScale() : p.textScale));
}
