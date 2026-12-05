/**
 * REGAIN i18n: Bahasa Indonesia (source) and English, type-safe keys, Intl formatting, speech language mapping.
 * Pure functions (no DOM/localStorage), shared by the PWA, the service worker and tests.
 *
 * Placeholders: `{name}`. Plurals: define `key.one` / `key.other` and call `translate(lang, "key", { count })`
 * (Intl.PluralRules picks the form; Indonesian always uses `other`).
 */
import { en } from "./en.ts";
import { id } from "./id.ts";

export const LANGS = ["id", "en"] as const;
export type Lang = (typeof LANGS)[number];
type AllKeys = keyof typeof id;
/** Keys usable directly (plural forms are reached through their base key). */
export type Key = AllKeys extends infer K ? (K extends `${infer B}.${"one" | "other"}` ? B : K) : never;
export type Vars = Record<string, string | number>;

export const dictionaries: Record<Lang, Record<AllKeys, string>> = { id, en };

export function isKey(k: string): k is Key {
  return k in id || `${k}.other` in id;
}

const pluralRules = new Map<Lang, Intl.PluralRules>();
function pluralForm(lang: Lang, n: number): "one" | "other" {
  let pr = pluralRules.get(lang);
  if (!pr) pluralRules.set(lang, (pr = new Intl.PluralRules(lang === "id" ? "id-ID" : "en-US")));
  return pr.select(n) === "one" ? "one" : "other";
}

export function translate(lang: Lang, key: Key, vars: Vars = {}): string {
  const d = dictionaries[lang] as Record<string, string>;
  let s = d[key];
  if (s === undefined && typeof vars.count === "number") {
    s = d[`${key}.${pluralForm(lang, vars.count)}`] ?? d[`${key}.other`];
  }
  if (s === undefined) return key; // unreachable for typed keys; visible rather than blank for data-driven keys
  const nf = numberFormat(lang);
  return s.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = vars[k];
    return v === undefined ? "" : typeof v === "number" ? nf.format(v) : v;
  });
}

/** For keys that come from data (API `message_key`, enum values): unknown keys fall back. */
export function translateAny(lang: Lang, key: string | null | undefined, fallback: Key, vars: Vars = {}): string {
  return translate(lang, key && isKey(key) ? key : fallback, vars);
}

/** Bahasa Indonesia for `id*`/`ms*` (Malay is mutually intelligible) or when nothing is known; English otherwise. */
export function detectLang(languages: readonly string[], saved?: string | null): Lang {
  if (saved === "id" || saved === "en") return saved;
  if (languages.length === 0) return "id";
  for (const l of languages) {
    const p = l.toLowerCase();
    if (p.startsWith("id") || p.startsWith("in") || p.startsWith("ms")) return "id";
    if (p.startsWith("en")) return "en";
  }
  return "en";
}

/** BCP-47 tag for TTS voices and speech recognition: follows the UI language. */
export const speechLang = (lang: Lang): string => (lang === "id" ? "id-ID" : "en-US");
export const locale = (lang: Lang): string => (lang === "id" ? "id-ID" : "en-GB");

const nfCache = new Map<Lang, Intl.NumberFormat>();
function numberFormat(lang: Lang): Intl.NumberFormat {
  let f = nfCache.get(lang);
  if (!f) nfCache.set(lang, (f = new Intl.NumberFormat(locale(lang))));
  return f;
}

/** Intl formatting bound to a language. Dates are shown in the device's time zone. */
export function formatters(lang: Lang) {
  const loc = locale(lang);
  const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto" });
  return {
    number: (n: number, digits = 0) => new Intl.NumberFormat(loc, { maximumFractionDigits: digits }).format(n),
    percent: (x: number) => new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 0 }).format(x),
    date: (d: Date | string) => new Intl.DateTimeFormat(loc, { dateStyle: "long" }).format(new Date(d)),
    weekdayDate: (d: Date | string) =>
      new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long" }).format(new Date(d)),
    time: (d: Date | string) => new Intl.DateTimeFormat(loc, { timeStyle: "short" }).format(new Date(d)),
    dateTime: (d: Date | string) =>
      new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeStyle: "short" }).format(new Date(d)),
    list: (items: string[]) => new Intl.ListFormat(loc, { type: "conjunction" }).format(items),
    /** "2 hari lalu" / "2 days ago", "kemarin" / "yesterday", "baru saja" / "now". */
    relative: (d: Date | string, now: Date = new Date()) => {
      const s = (new Date(d).getTime() - now.getTime()) / 1000;
      const a = Math.abs(s);
      if (a < 60) return rtf.format(0, "second");
      if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
      if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
      return rtf.format(Math.round(s / 86400), "day");
    },
  };
}
