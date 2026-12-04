# BLOCK 12 — Modules M6 (Mirror therapy & action observation) and M5 (Cognition)

## M6 — Mirror therapy & action observation
Harvest: remorehab (2D mirror across the midline, paced sets; MIT), mirror-hand (session script: choose hand →
mirror → finger touches → reach → own turn → one question → summary), the Sci Data 2026 VR-AOT paper (33 upper-limb
gestures chosen with physiotherapists) and the upper-limb exercise videos (exemplars).
- **Mirror mode**: split-screen mirroring of the healthy side onto the affected side with a clean seam, paced sets with
  audio cues, tracking still measuring the real affected side when it moves; a final "your turn" segment without the mirror
  that records the affected side's best effort.
- **Action observation → imagery → execution** loop: watch an exemplar (video or a simple 3D/2D avatar driven by recorded
  landmarks), a short guided imagery prompt, then perform; compare the attempt's trajectory to the exemplar (e.g. DTW
  on normalised landmarks) and show similarity as encouragement.
- Build a small library of exemplar movements from the exercise-video dataset, the VR-AOT dataset, and our own team videos
  (label each source).

## M5 — Cognition
Port and adapt from freefocusgames (visual search, Schulte, Stroop, digit/sequence memory, reaction time),
c-programming-games concepts, and CogniCare's memory/daily-task games (owner permission obtained; credit them).
- 4–5 short games with huge targets, no time pressure at "easy": pattern memory, target finding / visual search
  (watch for hemispatial neglect: log left-vs-right misses), sequence memory, daily-task sequencing (making tea, getting
  dressed, taking medicine), optional Stroop at "hard".
- Metrics: accuracy, reaction time, errors, left/right miss asymmetry; adaptive difficulty; voice-read instructions.
- Optional camera input (point with the hand to select) reusing the hand tracker, so the game doubles as motor practice.

## Acceptance
- Mirror mode runs fullscreen at target FPS on phone and laptop; seam and orientation correct for left and right affected sides.
- Each game: unit tests for scoring and adaptation; E2E smoke; full ID/EN; largest text size works.
Follow `prompts/_REPORT_FORMAT.md`.
