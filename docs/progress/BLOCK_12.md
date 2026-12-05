# Block 12 — Mirror therapy, action observation (M6) and cognition (M5)

## Outcome
REGAIN now has three new practice screens, all in Indonesian and English and usable at the largest text size:

| Screen | What it does |
|---|---|
| **Mirror therapy** (`#/cermin`) | The healthy side is reflected onto the affected side across the person's own midline, fullscreen, with paced sets, beeps and voice. Tracking keeps measuring the real affected side. It ends with a "your turn" segment without the mirror and one comfort question. |
| **Watch, imagine, do** (`#/amati`) | 12 exemplars: 8 avatar gestures from the VR-AOT dataset (CC BY 4.0) and 4 hand movements as line figures. A guided imagery prompt follows; the attempt is then compared with the exemplar by DTW and shown as encouragement ("x% like the example", movement size). |
| **Brain practice** (`#/otak`) | Pattern memory, finding pictures, remembering an order, daily task order, and an optional Stroop. Huge targets and no time limit; difficulty adapts. Misses are logged per side of the board, and a scanning anchor line is shown when one side is missed. Optional selection by pointing with the hand. |

## What was built / changed (paths)
- **`packages/cognition`** (new, pure, seeded):
  - `games.ts`: 5 games × 5 levels, versioned, snapshot;
  - `rounds.ts`: generators and scorers, left/right halves, `first_x`, a narrow-screen grid flip, daily-task
    prerequisites, Stroop interference;
  - `adapt.ts`: a 2-up / 2-down staircase;
  - `metrics.ts`: the side summary;
  - `content.ts`: emoji pictures and 5 Indonesian everyday tasks with prerequisites, plus distractors;
  - `rng.ts`;
  - 17 tests.
- **`packages/vision`**:
  - `mirror.ts`:
    - `MIRROR_MOVES` (6 moves, snapshot);
    - midline from the shoulders or between the wrists;
    - `mirrorLayout` (reflection = unmirrored video shifted by 2·seam − W);
    - `SeamTracker` (smoothing and a manual offset);
    - strict per-side hand pick;
    - arm-elevation fallback when the hips are hidden;
    - the `MirrorSession` state machine and its results.
  - `aot.ts`: body-relative arm/hand features, trajectory normalisation, DTW, logistic similarity,
    `compareBestWindow`.
  - `aotPlayer.ts`: library record type and replay.
  - `aotLibrary.ts`: generated; 20 records, 637 kB raw / 104 kB gzip; loaded lazily as its own chunk.
  - Tests: `test/mirror.test.ts`, `test/aot.test.ts` (100 vision tests in total).
- **`ml/bench`**:
  - `build_aot_exemplars.py`: VR-AOT pose/hands, person crop, 360p clips, landmark cache, the upper-limb dataset's hand
    exemplars, and `--team` for consented recordings;
  - `export_aot_series.py`;
  - `bm_aot1.ts`: BM-AOT-1 with the app's own code.
- **`apps/web/public/aot/`**: 16 VR-AOT clips (668 kB), committed through a `.gitignore` exception and cached
  cache-first by the service worker (with range requests).
- **Web**:
  - screens: `Cognition.tsx`, `Mirror.tsx`, `Observe.tsx`;
  - `vision/HandPointer.tsx` (index-finger cursor with a 1.2 s dwell) and `audio/beep.ts`;
  - routes `/otak`, `/cermin`, `/amati`, with Home cards and programme links (`cog_*`, `mirror_*`, `aot_*`);
  - `SessionDetail` shows, for the new modules and speech, one translated column per measure, the left/right note,
    the comfort answer and the best similarity. It previously showed "—" for all of them, and a side of "none" was
    labelled "Right".
  - **Stage fix:** the camera stage is no longer capped at 48 rem when it is a direct child of `.main`, so it covers
    the screen where the Fullscreen API is missing (iPad/iPhone Safari).
  - 258 new strings (988 keys).
- **API**:
  - the catalog adds 5 cognition games (pattern, search and daily as live v2 over their planned v1), 6 mirror moves
    (mirror_open_hand v2) and 12 AOT exemplars, built from the package snapshots (75 entries);
  - contract tests check catalog = cognition / mirror / AOT snapshots;
  - domain test for the new kinds and versions;
  - sync test for a touch-only cognition attempt (`framing: null`) and a mirror attempt.
- **E2E**:
  - `cognition.spec.ts` (desktop, phone WebKit);
  - `cognition-hand.spec.ts` (fake hand camera);
  - `mirror.spec.ts` and `observe.spec.ts`: a new `camera-avatar-chromium` project with the VR-AOT avatar as the
    webcam;
  - a11y and Lighthouse also cover `otak`, `cermin` and `amati`.
- **Docs**:
  - ADR-0015;
  - BENCHMARK_REPORT §12;
  - model card `aot_similarity.md`;
  - CREDITS (remorehab MIT, mirror-hand, freefocusgames, CogniCare, c-programming-games, VR-AOT);
  - LICENSES (VR-AOT CC BY 4.0, what is redistributed);
  - SCREENS, DEVICE_CHECKS (8 rows), TRACEABILITY, CLAUDE.md.

## Decisions
See [ADR-0015](../adr/0015-mirror-aot-cognition.md). In short:
- **Seam on the person's midline**, not the screen centre, with a one-`drawImage` reflection.
- **The session clock starts with the first tracking result:** on a laptop whose GPU is swapped for the CPU, frames
  can take about 10 s to arrive, which would otherwise swallow the first set.
- **VR-AOT exemplars:** front-view seated avatar, both arms, CC BY 4.0; the low-suitability gestures are excluded.
- **Shape similarity plus a separate size**, on a logistic scale anchored on BM-AOT-1 distances.
- **Best-window matching:** late starts and repeats do not ruin a try.
- **Cognition:** 2-up / 2-down staircase, no time limit, balanced left/right targets, anchor on a clear side
  difference, partial-order daily tasks, and a grid that turns on its side on phones.

## Verification
- **Unit tests** (`make test-web`):
  - vision **100** (mirror geometry, session, the arm fallback, AOT DTW and best window, library and snapshots);
  - cognition **17**; speech 37; api-client 4; ui-tokens 62; i18n 6 + check (**988 keys × 2**); web 57.
  - All passed.
- **API** (`make test`, real Postgres):
  - **247 passed**, 6 skipped. The skips are the contract tests, which need `packages/` mounted.
  - With the repo mounted (`-v $PWD:/repo`): **7/7 contract tests passed**, including catalog = cognition / mirror /
    AOT snapshots. Coverage is 96%.
- **Lint** (`make lint`): ruff plus TypeScript in all packages; exit 0.
- **BM-AOT-1** (`ml/bench/bm_aot1.ts`): numbers in the ADR and BENCHMARK_REPORT §12.
- **E2E, new specs:**
  - `cognition.spec.ts`, desktop:
    - full Indonesian session, 19 rounds: all passed; pattern levels 1,1,2,2,3,3 → 4; synced attempts checked;
      the session page shows translated measure columns;
    - Stroop in English: accuracy 1, interference recorded;
    - left-miss simulation: the note appears and the anchor shows next time.
  - `cognition.spec.ts`, phone WebKit at the largest text: level 1 and level 5 (8 × 5 turned to 5 × 8) boards, all
    targets ≥ 56 px, no sideways scroll, axe clean.
  - `cognition-hand.spec.ts`: the cursor follows the fake-camera hand, and touch still works.
  - `mirror.spec.ts`, affected left and right:
    - canvas pixels either side of the seam match (a true reflection);
    - the kept half equals the live selfie;
    - the seam sits at 0.3–0.7 of the width (on the avatar's shoulders);
    - fullscreen; ≥ 20 fps in headless Chromium;
    - the own turn has no mirror; synced with comfort and the per-part measures.
  - `observe.spec.ts`: exemplar video plays flipped with its CC BY source; line figure; imagery; the attempt
    (avatar, other-arm recording) scores > 0.4 similarity and > 0.5 size; synced.
- **Full Playwright suite**, final two runs in a row: **89 passed, 0 failed** each time, with 16 intended skips
  (desktop-only flows in other projects).
- **Earlier full runs found three real problems**, fixed before the final runs:
  1. **AOT and mirror timing:** recordings and sessions now start after the tracker has settled (after the GPU→CPU
     swap).
  2. **Seated elbow extension (Block 09) posture baseline:** under CPU load it got fewer than 5 samples in its 2 s
     window and silently skipped the posture measures. The window now stretches to 3.5 s until 5 samples arrive.
  3. **Phone WebKit failing 7 tests:** this turned out to be the Mac's display sleeping (headless WebKit hit-testing
     breaks). The HEAD build failed the same way. `make e2e` now runs under `caffeinate`.
- **Lighthouse** (`make lighthouse`): **accessibility 100 and best practices 100 on all 28 runs** (14 routes × mobile
  and desktop, including `/otak`, `/cermin` and `/amati`).

## Known issues / risks / skipped items
- **No stroke survivors yet:**
  - the AOT similarity scale comes from healthy people (exercise videos) and an avatar (VR-AOT);
  - the arm result on VR-AOT (AUC 0.975) is an optimistic upper bound, with the same performer for both arms;
  - 10% of wrong arm gestures still show ≥ 58%, so the number is labelled as encouragement.
- **Mirror frame rate on phones is unmeasured:** headless Chromium on the laptop reached ≥ 20 fps. The tracker runs
  at 2–3 fps there on CPU, which is fine for ranges but not for live feedback.
- **The hand-mirror moves (close-up)** are geometry-unit-tested but have no E2E: there is no two-hands-on-a-table
  fake video. This is in DEVICE_CHECKS.
- **The left/right flag** (≥ 6 targets per side, gap ≥ 0.3) is a design choice, not validated against clinical
  neglect tests.
- **Hand pointing:** cursor movement is tested; a full game played by dwell alone is not.
- **Test machine:** keep the display awake for WebKit E2E (`make e2e` does this on macOS).
- **Exemplars from the upper-limb dataset** stay landmark-only until its licence is confirmed. The 4 hand exemplars
  have no video.
- **No team recordings yet**; the `--team` path in `build_aot_exemplars.py` is ready.

## Next steps & what the team needs to decide
- **Device checks:** mirror fps and seam on 2–3 phones (DEVICE_CHECKS).
- **Consented recordings:** a few volunteers copying 3 VR-AOT gestures (right and wrong), and team exemplar videos.
- **Therapist review:**
  - the daily-task steps (Indonesian homes; e.g. make it "teh manis" vs "kopi");
  - the imagery script;
  - which VR-AOT gestures fit our patients.
- **Decide** whether the therapist view should show the "raw" AOT score (better at telling exercises apart) next to
  the patient's encouragement score.
- **Next block:** 12B (personal model, ADL, extras), then 13 (AI coach).
