# Block 01 — State-of-the-art research sweep

## Outcome
16 targeted searches produced verified proposal facts, a competitor table, a state-of-the-art summary and a benchmark
shortlist. The most valuable finding is a 2025 Frontiers study showing webcam compensation models reach about 50% accuracy
across patients but more than 90% within a patient, which directly supports REGAIN's per-patient model differentiator.
Two competitor names from ideation could not be verified and were removed. iOS PWA camera limits were confirmed as a real
risk.

## What was built / changed
- `docs/preliminary/PROBLEM_FACTS.md`: facts with status (✅/⚠️/❌) and citations, plus a ready proposal sentence.
- `docs/research/STATE_OF_THE_ART.md`: findings for questions 1–10 with implications.
- `docs/research/COMPETITORS.md`: 12 competitors/projects, comparison and positioning.
- `docs/research/CANDIDATES.md`: Block 03 benchmark shortlist (incl. BM-PERS-1 and BM-PHRASE-1 methods).
- `docs/10_IDEATION_DECISIONS.md`: corrections; `docs/02_PRD.md`: changelog 0.3.

## Decisions
None final (ADRs come with evidence in Blocks 03/04). Working positions: MediaPipe default + RTMPose challenger;
known-text phoneme/GOP scoring for target phrases; emulated fullscreen + single long-lived camera view on iOS.

## Verification
- Every number in `PROBLEM_FACTS.md` is linked to the page it came from. Statuses reflect search snippets and abstracts.
  Central numbers (deaths range, 8.3‰, age gradient, Frontiers 50% vs 90%, Kim et al. RCT) should be opened in full before
  final submission.

## Known issues / risks / skipped
- Death toll figures conflict across official statements (300k / 337k / 350k): present as a range.
- No official physiotherapist-to-population ratio found (only IFI's "shortage of 26,000").
- Canadian guideline wording on feedback and mirror therapy was not confirmed.
- MediaPipe tasks-vision latest version is ambiguous (0.10.35 vs 1.2.3 seen); resolve from npm in Block 03.
- Not researched yet: accessibility literature for elderly Indonesians (Block 06), LLM providers (Block 13), BPJS rehab
  coverage, telemedicine regulation.
- "Sync by Coglix Labs" and "Rehab Ranger" not found; "nyra therapy" not re-verified.

## Next steps & team decisions
- Team: use `PROBLEM_FACTS.md` + `COMPETITORS.md` for the proposal's background and innovation sections now (deadline 6 Dec).
- Physiotherapist / caregiver interview remains the biggest proposal weakness; even one interview helps.
- Next: Block 02 (repo audit), then Block 03 (benchmark).
