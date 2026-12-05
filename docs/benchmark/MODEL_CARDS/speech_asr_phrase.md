# Model card: REGAIN speech recognition and target-phrase scoring (Whisper on-device)

**Model:** OpenAI Whisper base (MIT), ONNX q8 export by onnx-community (commit `27a07b4`), run with transformers.js /
ONNX Runtime Web in a browser worker. Nothing is fine-tuned.

**Uses in REGAIN:**
- **Free recognition:** words of a read sentence heard vs the target ("Words heard clearly: n of N"); words heard in
  free speech (shown, never stored).
- **Closed-set naming:** every picture name is scored against the audio. The picture counts as named if its name wins
  with ≥ 40% of the total score, or if free recognition heard it. Synthetic single words: 10/10 in Indonesian and
  English, vs 4/10 for free recognition in Indonesian.
- **Known-text scoring:** the target phrase is teacher-forced through the decoder, and each word gets the geometric
  mean probability of its tokens. Words < 0.3 are "not clear yet"; < 0.1 are highlighted strongly.

**Not intended:**
- Diagnosing dysarthria or aphasia, or estimating severity.
- Comparing a person with others. Trends against the person's own earlier tries are what is shown.

**Evaluation (BM-ASR-1 / BM-PHRASE-1, `ml/bench/bm_asr1.ts`, the same code as the app):**
- TORGO (English): 261 utterances, 11 speakers (6 control and 5 dysarthric with files present in the local copy;
  12 single words + 12 sentences per speaker where available).
- Synthetic Indonesian/English: macOS voices, 2 speaking rates, clean and with noise at 10 dB SNR.
- The scorer has no fitted parameters, so the whole set is held out.

| Whisper base q8 | WER | CER | Phrase score: matched vs wrong phrase AUC |
|---|---|---|---|
| TORGO control | 0.21 | 0.15 | 0.96 |
| TORGO dysarthric, mild | 0.38 | 0.22 | 0.95 |
| TORGO dysarthric, moderate | 0.76 | 0.56 | 0.79 |
| TORGO dysarthric, severe | 0.92 | 0.72 | 0.72 |
| Indonesian synthetic, clean / 10 dB SNR | 0.45 / 0.53 | 0.16 / 0.28 | 0.97 / 0.87 |
| English synthetic, clean / 10 dB SNR | 0.01 / 0.02 | 0.01 / 0.02 | 1.00 / 1.00 |

Whisper tiny was worse on every accuracy row (`results/bm_asr1/summary.json`).

**What the numbers mean:**
- Free ASR fails on severe dysarthria (WER 0.92). So REGAIN never says "wrong" for a word the recogniser missed; it
  says "not clear yet", offers the model pronunciation, and counts retries without penalty.
- The known-text score still separates the intended phrase from a wrong one in severe speech (AUC 0.72), and better
  in mild speech (0.95).
- Indonesian WER is inflated by spelling and segmentation ("ke taman" / "ketaman", "Dokter" / "Dr."); CER is the
  fairer number.

**Limitations:**
- Indonesian is measured on synthetic speech only, with no Indonesian dysarthric speech at all.
- TORGO has 11 speakers.
- Severity labels follow the TORGO documentation.
- Thresholds 0.3/0.1 are provisional.
- Whisper can hallucinate on silence (the recorder's no-speech check runs first).
- Speed on low-end phones is unmeasured.
