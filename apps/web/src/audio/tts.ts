/**
 * Text-to-speech behind a small interface, so a cloud or on-device neural voice can replace the browser voice later
 * (PRD M7 provider interfaces). The voice language always follows the UI language.
 */
import { speechLang, type Lang } from "@regain/i18n";

export interface TtsService {
  readonly supported: boolean;
  speak(text: string, lang: Lang, opts?: { interrupt?: boolean; force?: boolean }): void;
  cancel(): void;
  hasVoice(lang: Lang): boolean;
}

class WebSpeechTts implements TtsService {
  readonly supported = typeof window !== "undefined" && "speechSynthesis" in window;
  enabled = true;
  /** `force`: speak even when voice guidance is off (the communication board is the person's own voice). */
  speak(text: string, lang: Lang, opts: { interrupt?: boolean; force?: boolean } = {}) {
    if (!this.supported || (!this.enabled && !opts.force) || !text) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(lang);
    const v = this.voiceFor(lang);
    if (v) u.voice = v;
    u.rate = 0.9; // slightly slower for older listeners
    if (opts.interrupt !== false) speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }
  cancel() { if (this.supported) speechSynthesis.cancel(); }
  private voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
    const tag = speechLang(lang).toLowerCase();
    const voices = speechSynthesis.getVoices();
    return voices.find((v) => v.lang.toLowerCase() === tag) ?? voices.find((v) => v.lang.toLowerCase().startsWith(tag.slice(0, 2)));
  }
  hasVoice(lang: Lang) { return this.supported && this.voiceFor(lang) !== undefined; }
}

export const tts = new WebSpeechTts();
