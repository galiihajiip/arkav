/**
 * Speech tasks as versioned data (snapshotted in test/fixtures/speech_tasks.snapshot.json; the API catalog is built
 * from that snapshot and a contract test keeps them equal, as for the vision exercises).
 */
import type { SpeechTaskId } from "./content";

export interface SpeechTask {
  id: SpeechTaskId;
  version: number;
  /** Seconds before recording stops on its own. */
  maxSec: number;
  /** Silence after speech that ends the recording (s). */
  stopSilenceSec: number;
  /** Items per session. */
  items: number;
  /** Numbers recorded per attempt (rep features). */
  metrics: string[];
  /** Uses on-device speech recognition (Whisper). */
  asr: boolean;
}

export const SPEECH_TASKS: Record<SpeechTaskId, SpeechTask> = {
  speech_vowel: { id: "speech_vowel", version: 2, maxSec: 30, stopSilenceSec: 0.8, items: 2, metrics: ["mpt", "f0_median", "f0_sd_st", "intensity_sd", "hnr"], asr: false },
  speech_pataka: { id: "speech_pataka", version: 2, maxSec: 12, stopSilenceSec: 1.2, items: 2, metrics: ["ddk_rate", "ddk_cv", "syllables"], asr: false },
  speech_read: { id: "speech_read", version: 1, maxSec: 15, stopSilenceSec: 1.5, items: 3, metrics: ["words_clear", "words_total", "wer", "speech_rate", "pause_ratio", "f0_sd_st", "intensity_sd"], asr: true },
  speech_phrase: { id: "speech_phrase", version: 2, maxSec: 10, stopSilenceSec: 1.2, items: 2, metrics: ["phrase_score", "words_unclear", "words_total"], asr: true },
  speech_naming: { id: "speech_naming", version: 1, maxSec: 8, stopSilenceSec: 1.2, items: 3, metrics: ["named", "name_share", "latency_s"], asr: true },
  speech_melody: { id: "speech_melody", version: 1, maxSec: 10, stopSilenceSec: 1.5, items: 1, metrics: ["pitch_match", "on_beat"], asr: false },
  speech_free: { id: "speech_free", version: 1, maxSec: 30, stopSilenceSec: 2.5, items: 1, metrics: ["speech_rate", "articulation_rate", "pause_ratio", "f0_sd_st", "words_heard"], asr: true },
};

/** The default session: one of each core task (free speech is optional). */
export const SESSION_ORDER: SpeechTaskId[] = ["speech_vowel", "speech_pataka", "speech_read", "speech_phrase", "speech_naming", "speech_melody"];
