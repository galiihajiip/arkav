# Block 11 — Speech module (M4): practice in Indonesian and English with on-device recognition

## Outcome
REGAIN now has a speech module (`#/bicara`): a full session (about 5 minutes) or single tasks.

| Task | What the person gets |
|---|---|
| Long "aaa" | Seconds held (personal best) and steadiness |
| "pa-ta-ka" | Syllables, speed and rhythm |
| Reading aloud | "Words heard clearly: n of N", with word chips |
| Meaningful phrases ("aku sayang kamu") | Clarity per word; unclear words named for practice |
| Picture naming | Correct, or a gentle hint |
| Singing a phrase | High/low notes on a visual beat |
| Optional free speech | Rate and pauses |

How it works:
- Recognition runs on the device (Whisper base); audio never leaves it.
- With consent, only numbers and our own item ids are synced.
- There is no dysarthria score (ADR-0005, ADR-0014).

## What was built / changed
- **`packages/speech`** (new):
  - `acoustics.ts`: Praat-compatible intensity, pitch (Boersma AC + Viterbi), HNR (cc), syllable nuclei and pauses
    (de Jong & Wempe), MPT, DDK.
  - `text.ts`: normalisation, word alignment, WER/CER, word scores, closed-set naming.
  - `melody.ts`, `audio.ts` (16 kHz resampler, dBFS, end-pointer).
  - `content.ts`: sentences, phrases and pictures in ID/EN.
  - `tasks.ts`: versioned tasks plus a snapshot.
  - `asr.ts`: Whisper via transformers.js (transcribe; known-text scoring with the encoder run once).
  - 37 tests, including every metric vs parselmouth on synthetic fixtures.
- **`ml/bench`**:
  - `export_speech_fixtures.py` (Praat KlattGrid / eSpeak fixtures + parselmouth references);
  - `bm_asr1.ts` (BM-ASR-1 / BM-PHRASE-1 with the app's own code).
- **API**:
  - attempts accept `framing: "audio"`;
  - 7 speech tasks live in the catalog (vowel/pataka/phrase v2; read, naming, melody, free v1), built from the
    snapshot;
  - contract test catalog = `SPEECH_TASKS`;
  - sync test for an audio attempt.
- **Web**:
  - `screens/Speech.tsx`;
  - `speech/useRecorder.ts` (AudioWorklet, raw audio, countdown with noise measurement, level meter, auto-stop,
    errors, replay);
  - `speech/worker.ts` + `useSpeech.ts` (analysis and Whisper in a worker, load progress);
  - `public/audio/recorder-worklet.js`;
  - Whisper base + ONNX Runtime served locally (pinned commit, SHA-256), cached by the service worker;
  - Home card; speech items in a programme open their task;
  - 95 new strings (730 keys).
- **E2E** (`e2e/speech.spec.ts`, project `speech-chromium`):
  - a full session in Indonesian and in English, synced and checked;
  - the real microphone path with a synthetic vowel as the fake mic;
  - retry and replay.

  Spoken items are macOS-voice files generated locally and fed through the same audio graph.
- **Docs**:
  - ADR-0014;
  - model card `speech_asr_phrase.md`;
  - BENCHMARK_REPORT §11;
  - SCREENS, DEVICE_CHECKS (6 speech rows), CREDITS, LICENSES, CLAUDE.md.

## Decisions
[ADR-0014](../adr/0014-speech-module.md):
- metrics ported from Praat and checked against it (no jitter/shimmer on phone microphones);
- whisper-base on-device (better than tiny on every accuracy measure);
- free ASR for "words heard clearly";
- known-text (teacher-forced) scoring for target phrases;
- closed-set scoring for picture naming;
- melody relative to the person's own pitch;
- no dysarthria-likeness score;
- numbers-only sync.

## Verification
| Check | Result |
|---|---|
| Speech metrics vs Praat (parselmouth) | F0 ≤ 0.3%, F0 SD ±0.01 st, intensity ±0.1 dB (frames ≤ 0.13 dB), MPT ±10 ms, syllables/pauses identical on 5 files; HNR ±1.5 dB on speech |
| BM-ASR-1 (TORGO, 261 utterances, 11 speakers) | base WER control 0.21, dysarthric 0.66 (severe 0.92); tiny 0.39 / 0.78 |
| BM-PHRASE-1 (matched vs wrong phrase AUC) | base: control 0.96, mild 0.95, moderate 0.79, severe 0.72; synthetic Indonesian 0.97 clean / 0.87 at 10 dB |
| Picture naming, synthetic single words | closed-set 10/10 ID and 10/10 EN; free ASR 4/10 ID |
| `make test` | API 246 passed, 4 skipped (container); 5/5 contract tests with the repo mounted. Vision 82, **speech 37**, api-client 4, ui-tokens 62, i18n 6 + **730 keys**, web 57 |
| `make lint` | clean (after `ruff format` of two long lines) |
| Speech E2E | 3/3: Indonesian session 2.9 min, English session 2.8 min, real mic path |
| Playwright on a clean `make up` | **81 passed, 0 failed**, twice in a row (8 intended skips: perf opt-in, device-specific) |
| Lighthouse | 100 / 100 on all **22** runs (incl. `#/bicara`) |

Bugs found and fixed:
- **Praat details.** The intensity window is 6.4 / min pitch, not 3.2. The octave cost is relative to the pitch
  ceiling; this caused octave errors, F0 SD 5.4 vs 1.1 st.
- **Benchmark read 91 of 261 TORGO utterances.** The CSV is CRLF, and `.` in JS regex does not match `\r`.
- **Indonesian picture naming failed in E2E.** Free Whisper turned "kucing" into "Buking". It was replaced by
  closed-set scoring.
- **Naming took 77 s per picture in the browser.** The encoder re-ran for every candidate; it now runs once (Node: 10
  names in 1 s).
- **Same-position Next/Record taps** were (correctly) blocked by the tremor guard; the E2E waits now.

## Known issues / risks / skipped items
- **No Indonesian speech from real people yet**, and no Indonesian dysarthric speech. Indonesian numbers are
  synthetic. BM-PHRASE-1-ID needs consented recordings.
- **Speed on phones is unknown.** whisper-base RTF is 0.8 on a laptop CPU in Node. A tiny-model fallback for slow
  devices is a follow-up (a device check is listed).
- **Thresholds are provisional:** phrase 0.3/0.1 and naming share 0.4.
- **Melody with TTS voices:** pitch match 0 in E2E (TTS does not sing high/low). The scorer is unit-tested; the
  real-voice check is a device check.
- **The Vite build also emits an unused 26 MB ORT WASM copy** in `assets/`. Browsers never download it (the app
  loads `/ort/`), but it bloats the image. Follow-up.
- **TORGO prompt texts are in `utterances.csv`.** Their redistribution is flagged in LICENSES.

## Next steps & what the team needs to decide
- **Team**: record consented Indonesian speech (5–10 people reading the sentences/phrases; ideally people with
  dysarthria via the clinic) to set the thresholds; check TORGO text redistribution.
- **Therapist**: are the sentences, phrases and pictures right for Indonesian patients? Is "words heard clearly"
  acceptable wording? Which tasks belong in the default session?
- **Teammate with a phone**: the speech rows in `docs/ui/DEVICE_CHECKS.md`, especially the time to a result.
- **Next block**: Block 12 (mirror therapy / action observation, cognition).
