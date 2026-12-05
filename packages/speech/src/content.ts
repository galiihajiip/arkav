/**
 * Speech practice content (Block 11): short, everyday, elderly-relevant material in Indonesian and English.
 * Sentences are 4–7 words; target phrases are the things a person most wants to be able to say; pictures are
 * high-frequency nouns shown as large emoji (no image assets, no licences).
 */
import type { Lang } from "./text";

export type SpeechTaskId = "speech_vowel" | "speech_pataka" | "speech_read" | "speech_phrase" | "speech_naming" | "speech_melody" | "speech_free";

export interface Sentence { id: string; text: Record<Lang, string> }

export const READ_SENTENCES: Sentence[] = [
  { id: "water", text: { id: "Saya mau minum air putih.", en: "I would like a glass of water." } },
  { id: "weather", text: { id: "Hari ini cuacanya cerah.", en: "The weather is nice today." } },
  { id: "glasses", text: { id: "Tolong ambilkan kacamata saya.", en: "Please pass me my glasses." } },
  { id: "breakfast", text: { id: "Saya sudah makan pagi.", en: "I have already had breakfast." } },
  { id: "grandchild", text: { id: "Cucu saya datang hari Minggu.", en: "My grandchildren visit on Sunday." } },
  { id: "thanks", text: { id: "Terima kasih banyak, Dokter.", en: "Thank you very much, doctor." } },
  { id: "garden", text: { id: "Saya ingin jalan-jalan ke taman.", en: "I want to walk in the garden." } },
  { id: "cooking", text: { id: "Ibu sedang memasak nasi goreng.", en: "Mother is cooking fried rice." } },
];

export const TARGET_PHRASES: Sentence[] = [
  { id: "love", text: { id: "Aku sayang kamu.", en: "I love you." } },
  { id: "drink", text: { id: "Saya mau minum.", en: "I want a drink." } },
  { id: "thanks", text: { id: "Terima kasih.", en: "Thank you." } },
  { id: "help", text: { id: "Tolong bantu saya.", en: "Please help me." } },
  { id: "morning", text: { id: "Selamat pagi.", en: "Good morning." } },
  { id: "hungry", text: { id: "Saya lapar.", en: "I am hungry." } },
];

export interface Picture { id: string; emoji: string; answers: Record<Lang, string[]> }

export const PICTURES: Picture[] = [
  { id: "apple", emoji: "🍎", answers: { id: ["apel", "buah apel"], en: ["apple"] } },
  { id: "house", emoji: "🏠", answers: { id: ["rumah"], en: ["house", "home"] } },
  { id: "cat", emoji: "🐈", answers: { id: ["kucing"], en: ["cat", "kitten"] } },
  { id: "key", emoji: "🔑", answers: { id: ["kunci"], en: ["key"] } },
  { id: "clock", emoji: "⏰", answers: { id: ["jam", "jam weker", "weker"], en: ["clock", "alarm clock", "alarm"] } },
  { id: "spoon", emoji: "🥄", answers: { id: ["sendok"], en: ["spoon"] } },
  { id: "book", emoji: "📖", answers: { id: ["buku"], en: ["book"] } },
  { id: "car", emoji: "🚗", answers: { id: ["mobil"], en: ["car"] } },
  { id: "banana", emoji: "🍌", answers: { id: ["pisang"], en: ["banana"] } },
  { id: "umbrella", emoji: "☂️", answers: { id: ["payung"], en: ["umbrella"] } },
];

/**
 * Melodic/rhythmic practice (melodic-intonation style): each syllable sits on a beat and is sung high (H) or low (L).
 * The engine checks pitch direction relative to the person's own middle pitch, and timing relative to the beat.
 */
export interface Melody { id: string; syllables: Record<Lang, string[]>; pattern: Record<Lang, ("H" | "L")[]>; beatMs: number }
export const MELODIES: Melody[] = [
  { id: "morning", syllables: { id: ["Se", "la", "mat", "pa", "gi"], en: ["Good", "mor", "ning", "to", "you"] },
    pattern: { id: ["L", "H", "H", "L", "L"], en: ["H", "H", "L", "L", "L"] }, beatMs: 700 },
  { id: "thanks", syllables: { id: ["Te", "ri", "ma", "ka", "sih"], en: ["Thank", "you", "ve", "ry", "much"] },
    pattern: { id: ["L", "H", "L", "H", "L"], en: ["H", "L", "H", "L", "L"] }, beatMs: 700 },
  { id: "drink", syllables: { id: ["Sa", "ya", "mau", "mi", "num"], en: ["I", "want", "a", "drink", "now"] },
    pattern: { id: ["H", "H", "L", "H", "L"], en: ["L", "H", "L", "H", "L"] }, beatMs: 700 },
];

export const WHISPER_LANG: Record<Lang, string> = { id: "indonesian", en: "english" };
