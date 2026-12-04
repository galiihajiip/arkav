// Minimal i18n for the scaffold. Block 06 replaces this with packages/i18n (type-safe keys, CI coverage check).
export const dictionaries = {
  id: {
    "app.tagline": "Raih kembali yang berarti.",
    "hello.title": "Cek koneksi sistem",
    "hello.body": "Tombol ini memastikan aplikasi, server, dan database sudah tersambung.",
    "hello.button": "Cek koneksi",
    "hello.checking": "Sedang mengecek…",
    "hello.connected": "Tersambung. Total pengecekan: {count}.",
    "hello.failed": "Belum tersambung ke server. Coba lagi sebentar lagi.",
    "settings.language": "Bahasa",
    "settings.textSize": "Ukuran teks",
    "settings.theme": "Tema",
    "theme.system": "Ikuti perangkat",
    "theme.light": "Terang",
    "theme.dark": "Gelap",
    "theme.contrast": "Kontras tinggi",
  },
  en: {
    "app.tagline": "Regain what matters.",
    "hello.title": "System connection check",
    "hello.body": "This button confirms the app, server and database are connected.",
    "hello.button": "Check connection",
    "hello.checking": "Checking…",
    "hello.connected": "Connected. Total checks: {count}.",
    "hello.failed": "Not connected to the server yet. Please try again shortly.",
    "settings.language": "Language",
    "settings.textSize": "Text size",
    "settings.theme": "Theme",
    "theme.system": "Follow device",
    "theme.light": "Light",
    "theme.dark": "Dark",
    "theme.contrast": "High contrast",
  },
} as const;

export type Lang = keyof typeof dictionaries;
export type Key = keyof (typeof dictionaries)["id"];

export function detectLang(languages: readonly string[] = navigator.languages ?? [navigator.language]): Lang {
  const saved = localStorage.getItem("regain.lang");
  if (saved === "id" || saved === "en") return saved;
  return languages.some((l) => l.toLowerCase().startsWith("id") || l.toLowerCase().startsWith("ms")) ? "id"
    : languages.length === 0 ? "id" : "en";
}

export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  return dictionaries[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}
