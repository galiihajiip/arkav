# ADR-0015: Mirror therapy, action observation (M6) and cognition games (M5)

- Status: accepted
- Date: 2026-12-05
- Builds on: ADR-0002 (on-device MediaPipe), ADR-0011/0012 (hand and upper-limb engines), ADR-0009 (offline sync)

## Context
Block 12 asks for:
- **M6 mirror therapy:** split-screen reflection of the healthy side with a clean seam, paced sets, tracking that
  still measures the affected side, and a final "your turn" without the mirror.
- **M6 action observation:** an exemplar movement, guided imagery, then execution compared with the exemplar.
- **M5 cognition:** 4–5 short, large-target games with no time pressure at easy levels, left/right logging for
  hemispatial neglect, adaptive difficulty, voice instructions and optional camera pointing.

Everything must run on a phone or laptop camera, fullscreen, in Indonesian and English.

## Options and decisions

### 1. Mirror composite
**Options:**
- (a) mirror the whole video (CSS `scaleX(-1)`): this is what every selfie view already does; it is not mirror therapy;
- (b) remorehab's canvas copy of the working half across the **screen centre**;
- (c) **(chosen)** the same canvas copy, across a seam on the **person's own midline**.

**Why (c):** with (b), anyone not sitting dead centre sees a broken body, such as two left shoulders or a missing
neck.

**How the midline is found:**
- upper body: the shoulder midpoint;
- hand moves: the point between the two wrists;
- the value is smoothed, falls back to the centre while unseen, and has big nudge buttons for a manual offset.

**How the reflection is drawn:**
- reflecting the selfie view about seam `s` equals drawing the **unmirrored** video shifted by `2s − W`;
- that video is clipped to the affected half;
- this is one `drawImage` per frame, so there is no pixel loop and it is cheap on phones.

**How the seam and orientation are checked:**
- unit tests cover the seam position, left/right orientation, cover cropping on a portrait phone and clamping
  (`packages/vision/test/mirror.test.ts`);
- the E2E test compares canvas pixels on both sides of the seam, and the kept half against a selfie drawing of the
  live video, for both affected sides (`e2e/mirror.spec.ts`).

### 2. Measuring during the mirror
- Tracking runs on the real, unmirrored frames.
- Mirror mode uses a **strict per-side hand pick**. The general `pickHand` falls back to "the first hand", which would
  measure the healthy hand twice.
- The session is a pure time-driven state machine (`MirrorSession`): mirrored sets → rests → short pause → own turn →
  done. It records:
  - the healthy side's range;
  - beats in which the healthy side clearly moved (≥ half its range);
  - the affected side's range during the mirror and in the own turn;
  - `ownVsHealthy` = the own-turn range ÷ the healthy range.
- The comfort question at the end ("fine / a bit sore / painful") is taken from mirror-hand.

### 3. Exemplars for action observation
**Options:**
- (a) the upper-limb exercise videos: real patients, but the licence is unconfirmed, so they cannot be deployed;
- (b) a 3D avatar we animate ourselves;
- (c) **(chosen)** the VR-AOT dataset's front-view avatar videos (CC BY 4.0 on Zenodo; 33 gestures chosen with
  physiotherapists; a left- and a right-arm version each).

**What ships from VR-AOT:**
- 8 gestures that can be done seated and mimed without the object, and that the paper's physiotherapists rated
  suitable;
- Reaching Lateral, Handle and the two Throw Ball gestures are excluded (rated not suitable).

**How the files were prepared:**
- the 16 clips were fetched by HTTP range requests from the 2.4 GB zip;
- each was cropped to the avatar and re-encoded at 360p (668 kB in total), with landmarks in crop coordinates;
- the upper-limb dataset adds 4 hand exemplars as **landmark numbers only**, drawn as a moving line figure;
- `build_aot_exemplars.py` also takes consented team recordings (`--team`), labelled with their source.

**How exemplars are shown:**
- every exemplar carries its source and licence, shown on the watch screen;
- the video is flipped to match the selfie view, so it moves like the person's reflection.

### 4. Comparing an attempt with an exemplar
**Features:** body-relative, so size, distance and side do not matter:
- arm: wrist and elbow relative to the moving shoulder, in shoulder widths, with x signed *outward*; this makes a
  left-arm exemplar comparable with a right-arm attempt;
- hand: openness and height.

**Normalisation:** each series is made relative to its own starting posture, trimmed to the moving part, and
resampled to 48 points.

**Distance:** DTW with a 20% Sakoe–Chiba band, averaged along the path.

**Display:**
- (shape) the shown similarity uses each trajectory scaled to its own size, so a weaker but correctly shaped
  movement is encouraged;
- the size is reported separately (`extentRatio`).

**BM-AOT-1** (docs/benchmark/BENCHMARK_REPORT.md §12; every pair is from two different people):

| Data | Measure | shape | raw |
|---|---|---|---|
| Hand features, exercise videos, 491 clips, 4 exercises | Right vs wrong exercise, pooled AUC | 0.78 | 0.83 |
| Same | Opening the hand, AUC | 0.95 | 0.98 |
| Same | Lifting the wrist, AUC | 0.66 | 0.71 |
| Same | Complete vs incomplete, extent-ratio AUC | 0.70–0.88 | |
| Arm features, VR-AOT, 33 gestures, other-arm version | Same vs different gesture, AUC | 0.975 | 0.978 |
| Same | Top-1 | 0.85 | 0.92 |

- **Arm features on the exercise videos:** shoulders are mostly out of frame (hand-centred camera), so only 2
  exemplars were usable. The arm features are for an upper-body view.
- **VR-AOT is an optimistic upper bound:** it uses the same performer and avatar for both sides.

**Decision:**
- shape similarity plus a separate size, for encouragement;
- raw separates exercises slightly better and is recorded in the benchmark for the therapist view later.

**Mapping:** logistic in the DTW distance, centred at 0.34 with width 0.065. This puts the typical same-movement
distance (0.13–0.16) near 95% and a different movement (0.54) near 4%.

**Limits:** 10% of wrong arm gestures still show ≥ 58%. The number is therefore labelled as encouragement, never a
grade.

### 5. Cognition games
**Package:** `packages/cognition`, pure, seeded and unit-tested; levels and versions are snapshot-tested like the
exercises.

**Games:**
- pattern memory;
- visual search;
- sequence memory;
- daily-task order;
- Stroop (optional, harder).

**Sources:**
- mechanics from freefocusgames;
- pattern, find and everyday-task content from CogniCare.

Both are used with owner permission and re-implemented.

**Choices:**
- **No time limit at any level:** reaction time is recorded, never displayed as pressure.
- **Adaptation:** a 2-up / 2-down staircase over 5 levels, so a single slip never demotes. The level reached is
  remembered per game on the device.
- **Neglect logging:** targets are split evenly between the left and right halves; a centre column counts for
  neither side.
  - Misses are counted per side, along with where the search started (`first_x`), as in cancellation tests.
  - A side is flagged only with ≥ 6 targets per side and a miss-rate gap ≥ 0.3.
  - The flag shows a gentle note and turns on a coloured **scanning anchor** on that edge in later boards (visual
    scanning training).
  - It is never called neglect or a diagnosis to the patient.
- **Daily tasks:** steps have prerequisites, so any sensible order is correct. For example, shirt and socks can go in
  either order, but socks must come before shoes.
- **Narrow screens:** a grid whose columns do not fit 64 px each turns on its side, so targets stay ≥ 56 px.
- **Stroop:** words are drawn on a dark card in every theme, so yellow keeps its contrast; the buttons show the
  colour name as well as the swatch.
- **Hand pointing (optional):** the index fingertip drives a large cursor; holding still for 1.2 s presses the button
  under it. It uses the same on-device hand tracker, and touch keeps working.

**Catalog:**
- cog_pattern_memory, cog_visual_search and cog_daily_sequence become live v2; their planned v1 entries stay as
  history;
- cog_sequence_memory and cog_stroop are new;
- the 6 mirror moves are live (mirror_open_hand v2);
- 12 `aot_*` exemplars are live;
- contract tests enforce catalog = package snapshots.

## Consequences
- **Licence obligations:**
  - VR-AOT clips and landmarks are redistributed under CC BY 4.0 with attribution (CREDITS.md, LICENSES.md, and the
    source line on the watch screen).
  - The paper itself (CC BY-NC-ND) is not copied.
- **What is not yet known:**
  - mirror frame rate on real phones (E2E measures it in headless Chromium only);
  - the similarity scale on stroke survivors;
  - whether the left/right flag agrees with clinical neglect tests.

  All three are listed as team checks in docs/progress/BLOCK_12.md.
