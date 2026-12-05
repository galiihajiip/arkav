/**
 * M13 communication board (AAC): large picture tiles that speak a short message in Indonesian or English. Families can
 * add their own tiles and hide ones they do not need; the board is stored on the device (works offline) and, for a
 * signed-in patient, also in their profile so it follows them to another device. Pure helpers (tested in logic.test.ts).
 */
export interface AacTile {
  id: string;
  emoji: string;
  /** What the tile says, per language. Custom tiles may give one text for both. */
  text: { id: string; en: string };
  /** Urgent tiles are coloured and say it twice, with a chime first. */
  urgent?: boolean;
  custom?: boolean;
}

export const DEFAULT_TILES: readonly AacTile[] = [
  { id: "thirsty", emoji: "🥤", text: { id: "Saya haus", en: "I am thirsty" } },
  { id: "hungry", emoji: "🍚", text: { id: "Saya lapar", en: "I am hungry" } },
  { id: "pain", emoji: "🤕", text: { id: "Saya sakit", en: "I am in pain" }, urgent: true },
  { id: "toilet", emoji: "🚻", text: { id: "Saya perlu ke toilet", en: "I need the toilet" }, urgent: true },
  { id: "family", emoji: "👨‍👩‍👧", text: { id: "Tolong panggil keluarga", en: "Please call my family" }, urgent: true },
  { id: "tired", emoji: "😴", text: { id: "Saya lelah, ingin istirahat", en: "I am tired, I want to rest" } },
  { id: "cold", emoji: "🥶", text: { id: "Saya kedinginan", en: "I am cold" } },
  { id: "hot", emoji: "🥵", text: { id: "Saya kepanasan", en: "I am hot" } },
  { id: "medicine", emoji: "💊", text: { id: "Waktunya minum obat", en: "It is time for my medicine" } },
  { id: "yes", emoji: "✅", text: { id: "Ya", en: "Yes" } },
  { id: "no", emoji: "❌", text: { id: "Tidak", en: "No" } },
  { id: "thanks", emoji: "🙏", text: { id: "Terima kasih", en: "Thank you" } },
  { id: "love", emoji: "❤️", text: { id: "Aku sayang kamu", en: "I love you" } },
  { id: "pray", emoji: "🕌", text: { id: "Saya ingin beribadah", en: "I would like to pray" } },
  { id: "position", emoji: "🛏️", text: { id: "Tolong bantu ubah posisi saya", en: "Please help me change position" } },
  { id: "breathless", emoji: "😮‍💨", text: { id: "Saya sesak napas", en: "I am short of breath" }, urgent: true },
];

/** Picture choices offered when the family adds a tile. */
export const EMOJI_CHOICES = ["🙂", "😢", "🍵", "☕", "🍌", "🍞", "📺", "📻", "📱", "🚿", "🪥", "👓", "🧥", "🚶", "🪑", "🌙", "☀️", "👋", "🎵", "📖", "🧸", "🐈"] as const;

export interface AacConfig { custom: AacTile[]; hidden: string[] }
export const EMPTY_CONFIG: AacConfig = { custom: [], hidden: [] };

export function boardTiles(cfg: AacConfig): AacTile[] {
  return [...DEFAULT_TILES.filter((t) => !cfg.hidden.includes(t.id)), ...cfg.custom];
}

export function addTile(cfg: AacConfig, emoji: string, text: string, id = `c${Date.now().toString(36)}`): AacConfig {
  const clean = text.trim().slice(0, 80);
  if (!clean) return cfg;
  return { ...cfg, custom: [...cfg.custom, { id, emoji, text: { id: clean, en: clean }, custom: true }].slice(0, 40) };
}
export function removeTile(cfg: AacConfig, id: string): AacConfig {
  return DEFAULT_TILES.some((t) => t.id === id)
    ? { ...cfg, hidden: [...new Set([...cfg.hidden, id])] }
    : { ...cfg, custom: cfg.custom.filter((t) => t.id !== id) };
}
export const restoreDefaults = (cfg: AacConfig): AacConfig => ({ ...cfg, hidden: [] });

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/**
 * Voice use: the tile whose words best match what was heard (e.g. "haus" → "Saya haus"). Words shared by every tile
 * ("saya", "i", "am") are ignored so a short keyword is enough.
 */
export function matchSpoken(heard: string, tiles: readonly AacTile[], lang: "id" | "en"): AacTile | null {
  const stop = new Set(lang === "id" ? ["saya", "aku", "tolong", "ingin", "mau", "perlu", "ke"] : ["i", "am", "a", "the", "my", "please", "to", "need", "want"]);
  const words = norm(heard).split(" ").filter((w) => w.length > 1 && !stop.has(w));
  if (!words.length) return null;
  let best: { t: AacTile; score: number } | null = null;
  for (const t of tiles) {
    const tw = new Set(norm(t.text[lang]).split(" ").filter((w) => !stop.has(w)));
    const score = words.filter((w) => tw.has(w) || [...tw].some((x) => x.length > 3 && (x.startsWith(w) || w.startsWith(x)))).length;
    if (score > 0 && (!best || score > best.score)) best = { t, score };
  }
  return best?.t ?? null;
}

const KEY = (owner: string) => `regain.aac.${owner}`;
export function loadConfig(owner: string): AacConfig {
  try { return { ...EMPTY_CONFIG, ...(JSON.parse(localStorage.getItem(KEY(owner)) ?? "null") ?? {}) }; } catch { return EMPTY_CONFIG; }
}
export function saveConfig(owner: string, cfg: AacConfig) { localStorage.setItem(KEY(owner), JSON.stringify(cfg)); }
