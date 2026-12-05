/**
 * Voice commands (start / stop / next / repeat / help) in Bahasa Indonesia and English, via the Web Speech API where
 * available (Chrome, Edge, Safari). The recogniser's raw transcript is always shown ("Saya dengar: …") so a mis-heard
 * command is visible, never silent. Unsupported browsers (Firefox) show the feature as unavailable.
 */
import { speechLang, type Lang } from "@regain/i18n";

export type Command = "start" | "stop" | "next" | "repeat" | "help";

// Words matched anywhere in the utterance (lower case, accents stripped). Several forms for regional speech.
const COMMANDS: Record<Lang, Record<Command, string[]>> = {
  id: {
    start: ["mulai", "mulailah", "ayo", "lanjutkan latihan", "start"],
    stop: ["berhenti", "stop", "selesai", "cukup", "jeda", "istirahat"],
    next: ["lanjut", "berikutnya", "selanjutnya", "next"],
    repeat: ["ulangi", "ulang", "sekali lagi", "apa tadi"],
    help: ["bantuan", "tolong", "bantu"],
  },
  en: {
    start: ["start", "begin", "go"],
    stop: ["stop", "pause", "finish", "enough", "rest"],
    next: ["next", "continue", "skip"],
    repeat: ["repeat", "again", "say that again", "what"],
    help: ["help"],
  },
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N} ]/gu, " ");

/** Match an utterance to a command. Safety first: "help" and "stop" win over everything else in the same phrase. */
export function matchCommand(utterance: string, lang: Lang): Command | null {
  const text = ` ${norm(utterance).replace(/\s+/g, " ").trim()} `;
  for (const cmd of ["help", "stop", "repeat", "next", "start"] as const) {
    if (COMMANDS[lang][cmd].some((phrase) => text.includes(` ${phrase} `))) return cmd;
  }
  return null;
}

type Rec = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecCtor = new () => Rec;

export function voiceSupported(): boolean {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export type VoiceError = "unsupported" | "denied" | "no_mic" | "network" | "other";

/** Continuous listener; restarts itself after browser timeouts until `stop()` is called. */
export function listen(lang: Lang, handlers: {
  onHeard: (text: string, final: boolean) => void;
  onCommand: (cmd: Command, text: string) => void;
  onError: (e: VoiceError) => void;
}): { stop: () => void } {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) { handlers.onError("unsupported"); return { stop() {} }; }
  let active = true;
  let rec: Rec | null = null;
  const begin = () => {
    rec = new Ctor();
    rec.lang = speechLang(lang);
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        const text = r[0]?.transcript ?? "";
        handlers.onHeard(text, r.isFinal);
        if (r.isFinal) { const cmd = matchCommand(text, lang); if (cmd) handlers.onCommand(cmd, text); }
      }
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      active = e.error === "network" ? active : false;
      handlers.onError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied"
        : e.error === "audio-capture" ? "no_mic" : e.error === "network" ? "network" : "other");
    };
    rec.onend = () => { if (active) setTimeout(() => active && begin(), 250); };
    try { rec.start(); } catch { handlers.onError("other"); }
  };
  begin();
  return { stop: () => { active = false; rec?.abort(); } };
}
