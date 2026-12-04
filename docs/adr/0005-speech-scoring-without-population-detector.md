# ADR-0005: Speech practice uses personal trends and target-phrase scoring, not a population dysarthria detector

- Status: accepted
- Date: 2026-12-04

## Context
BM-SPEECH-1 (TORGO, leave-one-speaker-out): AUC 0.68, mild speakers missed, a control flagged. Free ASR fails on dysarthric
speech (WER ≈ 62% in literature) and "auto-corrects" slurred words. No Indonesian dysarthric dataset exists.

## Decision
- Patients see practice metrics (phonation time, DDK rate/regularity, pauses, loudness) and target-phrase accuracy, framed
  as progress against **their own baseline**.
- Target phrases ("aku sayang kamu", "saya mau minum") are scored with known-text phoneme scoring (CTC posteriors / GOP),
  pending BM-PHRASE-1 on a consented Indonesian recording set.
- No "dysarthria probability" in the patient UI. Therapists may see the research score with its limitations.
