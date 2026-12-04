# BLOCK 11 — Module M4: Speech (dysarthria/aphasia-oriented practice)

Goal: speech practice that works for **Indonesian and English** speakers, with metrics that are meaningful across
languages, and an intelligibility signal where ASR supports the language. Harvest: dysarthria-main (frozen WavLM +
small head, speaker-level evaluation), Dysarthic-Speech (HuBERT + LoRA, speaker-independent split), asr-dysarthria
(wav2vec2 dysarthric ASR with ONNX in the browser, English), neuros-rehab (voice-first interaction). Use Block 03 winners.

## Build
- Tasks: sustained "aaa" (maximum phonation time, loudness/pitch stability), DDK "pa-ta-ka" (rate, regularity),
  read-aloud sentences (curated short Indonesian and English sets with large text and audio model), picture naming
  (aphasia-friendly, big images), optional free speech (one sentence about today).
- Language-agnostic acoustic metrics (speech rate, pause ratio, DDK rate/regularity, MPT, intensity/pitch variability,
  voice-quality features); computed on-device where feasible, else in the worker.
- Intelligibility: ASR transcript vs the target sentence (CER/WER) using the Block 03 ASR choice for each language;
  show it as a friendly progress meter ("Kata yang terdengar jelas: 8 dari 10").
- **Target-phrase practice** (e.g. "aku sayang kamu", "saya mau minum", "terima kasih"): per-word/syllable accuracy
  using the BM-PHRASE-1 winner; highlight unclear words; replay the model pronunciation (TTS) and the patient's attempt;
  track the personal trend.
- Rhythmic/melodic practice: sentences with a beat and pitch contour; pitch tracking shows how closely the patient follows.
- Dysarthria-likeness score: include only if Block 03 shows a defensible speaker-independent result; restrict it to the
  languages it was validated on, show only as a trend for the therapist, and disclose limits.
- Recording UX: big record button, countdown, live level meter, auto-stop on silence, re-try without penalty, noise
  warning; audio stays on device unless consent is given.

## Acceptance
- Unit tests for every acoustic metric against reference implementations (e.g. Praat/parselmouth values on sample files).
- Speaker-independent evaluation numbers reproduced in an offline test; model card with language limitations.
- E2E: one full speech session with recorded fixtures (Playwright fake audio input) in ID and EN; results synced.
Follow `prompts/_REPORT_FORMAT.md`.
