# ADR-0014: Speech module (M4): Praat-compatible metrics, on-device Whisper, known-text phrase scoring

- Status: accepted
- Date: 2026-12-05
- Builds on: ADR-0005 (no population dysarthria detector for patients)

## Context
Block 11 asks for speech practice in Indonesian and English:
- sustained vowel;
- DDK "pa-ta-ka";
- reading aloud;
- target phrases;
- picture naming;
- melodic/rhythmic practice;
- free speech.

It also needs language-agnostic acoustic metrics, an intelligibility signal where ASR supports the language, per-word
accuracy for target phrases, and the rule that audio stays on the device unless consent is given.

The constraints are elderly users, phones, Indonesian, and that free ASR "auto-corrects" slurred speech.

## Options
**Acoustic metrics:**
1. a WASM build of Praat;
2. server-side parselmouth (audio leaves the device);
3. **a TypeScript port of the Praat algorithms, checked against parselmouth (chosen)**.

**ASR:**
1. Web Speech API (Chrome sends audio to a server; Firefox has none);
2. the dysarthric wav2vec2 from asr-dysarthria (English only, about 1.2 GB);
3. **Whisper via transformers.js (multilingual, on-device ONNX, q8; chosen)**: tiny (40 MB) or base (76 MB).

**Phrase scoring:**
1. free ASR + word edit distance (auto-corrects);
2. wav2vec2-XLSR phoneme GOP (about 1.2 GB, needs Indonesian G2P);
3. **Whisper teacher forcing (chosen)**: feed the target text as decoder input and read each target token's
   probability given the audio. The per-word score is the geometric mean over the word's tokens. It is the same model
   and download, works in both languages, and has no fitted parameters.

## Decisions
1. **Metrics** (`packages/speech/src/acoustics.ts`):
   - intensity (Praat Kaiser window);
   - pitch (Boersma autocorrelation + Praat candidate strengths with the octave cost relative to the pitch ceiling +
     Viterbi);
   - HNR (cross-correlation, like "To Harmonicity (cc)");
   - de Jong & Wempe syllable nuclei and pauses;
   - maximum phonation time;
   - DDK rate and regularity (CV).

   Each metric is checked against parselmouth on synthetic Praat/eSpeak fixtures. Jitter and shimmer are left out:
   they are not reliable on uncalibrated phone microphones with compression.
2. **Recording**:
   - an AudioWorklet with echo cancellation, noise suppression and AGC off (they distort loudness and pitch);
   - countdown that measures room noise;
   - live level meter;
   - end-pointing (12 dB above the noise floor to start, `stopSilenceSec` below floor + 6 dB to stop);
   - noise, too-loud and no-speech messages;
   - retry without penalty (the last try counts);
   - replay of the attempt and of a TTS model.
3. **ASR = whisper-base q8, on-device in a worker**:
   - model files pinned to a commit and SHA-256 checked, served from `/models`;
   - ONNX Runtime from `/ort`;
   - no CDN; cached by the service worker.

   BM-ASR-1 shows base is better than tiny on every accuracy measure (TORGO control WER 0.21 vs 0.39, Indonesian
   synthetic CER 0.16 vs 0.24, dysarthric phrase AUC 0.83 vs 0.77). The cost is size (76 vs 40 MB) and speed (RTF 0.82
   vs 0.39 on a laptop CPU).
4. **Intelligibility** = words of the target sentence heard by free ASR, shown as "Words heard clearly: 8 of 10",
   because that is what a listener experiences. **Target phrases** use the known-text score per word: clear ≥ 0.3,
   unclear < 0.1 (provisional, from BM-PHRASE-1 group means). Unclear words are highlighted and named for practice.
5. **Melody**:
   - high/low relative to the person's own pitch range (any voice);
   - timing from their first syllable (a late start is not an error);
   - a visual beat only, because a metronome sound would be recorded.
6. **No dysarthria-likeness score.** BM-SPEECH-1 (AUC 0.68) is not defensible. The speaker-level separation in
   BM-ASR-1 (0.97, 11 speakers) comes from 11 people, all English. It is reported for research, not shown to
   patients or therapists as a score.
7. **Privacy**:
   - audio stays in memory on the device;
   - recognition runs on the device;
   - with consent, sync carries numbers and the ids of our own practice items (and which target words were unclear),
     never a transcript;
   - free-speech transcripts are shown on screen only.
8. **Tasks as versioned data** (`SPEECH_TASKS`), snapshotted. The API catalog is built from the snapshot, and a
   contract test keeps them equal.

## Consequences
- The first recognition downloads 76 MB once, with a progress message. If it cannot load, practice continues with
  acoustic measures and a plain message.
- On slow phones, recognition may take several seconds per sentence. This needs a device check; a tiny-model fallback
  is a follow-up.
- Indonesian is validated only on synthetic speech. Consented Indonesian recordings, including from people with
  dysarthria, remain the key to-do (BM-PHRASE-1-ID).
