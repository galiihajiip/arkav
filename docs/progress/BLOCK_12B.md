# Block 12B — Personal models (M11), daily activities with real objects (M12), extra therapy tools (M13)

## Outcome
REGAIN's differentiator now runs end to end:
- a therapist calibrates a patient's exercise in person, labelling each movement as it happens;
- a personal model is trained in the browser and stored as a version;
- the patient's practice is scored only when the model is sure; otherwise the movement goes to a review queue;
- the therapist sees why the model judged a movement and retrains from it.

The webcam BM-PERS results are reproduced by the app's own code. Also new:
- three daily activities with real objects (an object detector chosen by benchmark, plus landmark phase segmentation);
- seven extra tools: communication board, weak-hand reminders, weekly function tests, phone as a sensor, an EMG game
  with a simulator, a mood and fatigue journal, and swallowing and walking education.

All of them are in ID/EN.

## What was built / changed (paths)

### M11 personal models
- **`packages/vision`:**
  - `personalLoop.ts`: training from labels, leave-one-out estimate, population prior gated by its cross-person AUC,
    explanations (nearest labelled reps, feature contributions), uncertainty-ordered review, drift;
  - `personal.ts`: logit blending, `standardise`, an "unfamiliar" abstain reason, sample weights;
  - `runner.ts`: per-rep clip features for every rep and partial, any `RepJudge`;
  - `popPriors.ts`: generated;
  - test `personalLoop.test.ts` with fixture `bm_pers_webcam.json.gz` (491 clips × 14 features + the scikit-learn
    reference).
- **`ml/bench/export_pers_fixture.py`**.
- **API:**
  - `GET /patients/{id}/reps`: filters by exercise, side, labelled and abstained; newest first;
  - arm trace layout (9 pose points);
  - the personal-model body may be up to 128 kB (training reps included).
- **Web:**
  - `personal/models.ts`: load and cache a model, train and save;
  - `screens/Personal.tsx`: the models card on the patient page and the review screen `#/tinjau/:id`;
  - calibration mode in `Exercise.tsx`: `?calibrate=1&patient=&n=&caution=`, a live labelling bar, upload → labels →
    train;
  - the patient sees the verdict and the model version;
  - `components/Replay.tsx`: hand or arm replay, per-rep segments and timeline marks;
  - `SessionDetail` uses it.

### M12 daily activities
- **`ml/bench/bm_obj1.py`** (BM-OBJ-1).
- **`packages/vision/src/adl.ts`:**
  - 3 tasks, versioned;
  - `locateObject`, `gripPoint`, the `AdlTracker` phase machine, LDLJ and sub-movements;
  - `adl.test.ts` with the VR-AOT golden sequence `adl_move_can.json.gz` from `ml/bench/export_adl_fixture.py`, plus
    synthetic cup and spoon movements.
- **Worker:** EfficientDet-Lite2 int8 object detector, CPU, about 3 times per second (`Frame.objects`); the model is
  downloaded at build with a pinned SHA-256.
- **`screens/Adl.tsx`:** safety gate, find the object (auto, tap, or "my hand is on it"), phase cues, result, sync.

### M13 tools
- **`packages/vision`:** `motion.ts` (phone sensor) and `ftest.ts` (blocks, pegs, pinch), with `tools.test.ts`.
- **`apps/web/src/tools`:** `aac.ts`, `reminders.ts`, `weakHand.ts`, `journal.ts`.
- **`apps/web/src/emg`:** `emg.ts` (serial, BLE and simulator sources, envelope, activation, balloon game) and the
  generated `musedSim.ts` (from `ml/bench/export_emg_sim.py`).
- **Screens:** `Aac.tsx` (`#/papan`), `WeakHand.tsx` (`#/tangan-lemah`), `Journal.tsx` (`#/jurnal`), `FTest.tsx`
  (`#/tes-fungsi`, plus the therapist trend card), `Sensor.tsx` (`#/sensor`), `Emg.tsx` (`#/otot`), `Learn.tsx`
  (`#/belajar`, plus the therapist reminders card).
- **Home:**
  - "Daily activities" and "More tools" cards;
  - banners for a lighter day and missed reminders;
  - plan links for `adl_`, `ft_` and `phone_` exercises.
- **Exercise** applies a lighter target on a tiring or painful day.
- **API:**
  - migration `0005`: `symptom_checks.mood`, `assessments.kind = weak_hand`, `alerts.kind = low_mood`;
  - low-mood rule: 3 daily entries in a row, one alert per day;
  - `PATCH /profile` merges `extra` (a `null` value deletes a key).

### Catalog, i18n, tests, docs
- **Catalog:** +8 live entries (3 `adl` with `adl_cup_to_mouth` at v2, 2 `function_test`, 3 `sensor`), built from
  package snapshots and enforced by a new contract test.
- **i18n:** 337 new strings (1,325 keys × 2).
- **E2E:**
  - new specs: `personal.spec.ts`, `adl.spec.ts` (new `camera-adl-chromium` project), `tools.spec.ts`;
  - a11y and Lighthouse also cover the new routes;
  - the ADL clip is committed at `e2e/fixtures/vraot_move_can_right.mp4` (81 kB, CC BY 4.0).
- **Docs:**
  - ADR-0016;
  - BENCHMARK_REPORT §13;
  - model cards: `adl_object_phases.md` (new), `personal-rep-quality.md` (updated);
  - CREDITS, LICENSES;
  - SCREENS, DEVICE_CHECKS (+8 rows), TRACEABILITY, CLAUDE.md.

## Decisions
See [ADR-0016](../adr/0016-personal-models-adl-extras.md). In short:
- **Personal model = logistic regression** (stable with 4–20 labels; explainable).
- **Population prior only where it generalises** (LOSO AUC ≥ 0.75). Blending hurt opening the hand (0.995 → 0.946).
- **Abstain when uncertain or unfamiliar.** On the clips, accuracy on scored reps rises from 0.90–0.96 to 0.95–0.99.
- **Object detector: EfficientDet-Lite2 int8.** It only locates the object; the phases come from landmarks, because a
  held object is found in about 22% of frames.
- **Reminders are local** (no push server yet). **Function tests are labelled as proxies.** **Swallowing and walking are
  education only.**

## Verification
- **Unit tests** (`make test`):
  - vision **128**, including:
    - BM-PERS webcam reproduced (app = scikit-learn ±0.001);
    - the personal loop;
    - ADL on the golden clip at 30, 6, 4 and 3 fps, plus synthetic cup and spoon;
    - tools;
  - web **67** (includes 9 for the tools); cognition 17; speech 37; api-client 4; ui-tokens 62; i18n 6 + check
    (**1,334 keys × 2**).
  - All passed.
- **API:**
  - `make test` (real Postgres): **253 passed**, 7 skipped (the contract tests, which need `packages/`). Coverage 96%.
  - With the repo mounted (`-v $PWD:/repo -w /repo/apps/api`): **260 passed, 0 skipped**, including the new contract
    test for ADL, function-test and sensor catalog entries = package snapshots.
  - New tests: the reps listing (review queue, training set, access), arm trace, journal mood and low-mood alert,
    weak_hand, profile `extra` merge, a model carrying 200 training reps.
- **Lint** (`make lint`): ruff plus TypeScript in all packages; clean. New and changed Python is `ruff format`-ed.
- **BM-OBJ-1** run (§13b). The BM-PERS export and the ADL and EMG exports were re-run.
- **E2E, new specs:**
  - `personal.spec.ts`:
    - a verified therapist calibrates on their own device with live labels;
    - the last movement is labelled on the result page → model v1 (training reps stored, caution "careful");
    - the patient's 3 repetitions were scored by the model, all 3 abstaining, so the review queue was exercised;
    - the therapist page shows the model; the review queue shows the reason, nearest labelled movements and a replay;
    - one label → retrain → **v2** with n + 1.
  - `adl.spec.ts`:
    - **move an object:** the avatar's can is **found by the camera** (EfficientDet-Lite2 in the worker); the phases
      reach → grasp → transport are seen; a move with times is synced;
    - **cup task:** safety gate → located → practice view.
  - `tools.spec.ts`:
    - AAC (dark mode, largest text, ≥ 56 px tiles, add and hide, stored, profile copy);
    - journal (shared with mood; a lighter session on Home and in the exercise);
    - weak hand (score, synced);
    - function test by mouse (2 blocks over the wall, synced to the trend);
    - phone sensor (3 reps from synthetic orientation events; "no motion sensor" on a laptop);
    - EMG simulator (calibrate → star);
    - swallowing and walking (therapist reminder shown, axe clean).
  - Passed on desktop and tablet Chromium and phone WebKit. The function test is skipped on phone WebKit: Playwright's
    mouse drag is not touch there.
  - **a11y spec** covers the 8 new routes in 3 themes × 2 text sizes: clean.
- **Full Playwright suite** (`make e2e`):
  - run 1: **111 passed, 0 failed** (18 intended skips);
  - run 2: 110 passed, **1 failed**. The failure was the Block 09 arm test (`arm.spec.ts`: no repetition within 120 s
    under parallel camera-test load). Re-run alone 3× (`--repeat-each=3`): **15/15 passed**. This is a load flake, not a
    regression.
  - An earlier full run also caught a real race: two quick AAC profile saves could finish out of order. Saves are now
    serialised; the tools spec then passed twice in a row.
- **Lighthouse** (`make lighthouse`): **accessibility 100 and best practices 100 on all 40 runs** (20 routes × mobile and
  desktop, including the 6 new screens).
- **Real bugs found and fixed while verifying:**
  1. **Three or more MediaPipe tasks in one module worker failed** ("ModuleFactory not set"): tasks-vision imports its
     WASM loader once and clears the factory after each task. The worker now restores it before every task. The error
     message to the user was already plain ("the AI model could not load").
  2. **ADL at a low frame rate:** a frame-count median and EMA smeared movement over seconds at the 3 fps of a busy
     CPU. Both are now time-based; unit tests run the golden clip at 3, 4 and 6 fps. The ADL screen uses the lite pose
     model and runs the detector twice per second.
  3. **Calibration ended before the last movement could be labelled.** The result page now lists unlabelled movements
     and has "Save and train the model".
  4. **Desktop Chrome answers "denied" to the motion-permission call when it has no sensor.** The message is now "no
     motion sensor", except on iOS.
  5. **A pre-existing report test failed between 00:00 and 07:00 WIB** (UTC vs WIB day). Fixed in the test.

## Known issues / risks / skipped items
- **No stroke-survivor data for M11:**
  - the reproduced numbers come from healthy volunteers simulating incomplete movements;
  - TRSP (§3b) is Kinect and is not re-run in the browser.
- **The cup-to-mouth clip was not recorded.** The acceptance asked for a team-recorded clip, which needs consent and the
  team.
  - Cup and spoon are covered by synthetic landmark sequences and the cup task's E2E start.
  - The full movement E2E uses the VR-AOT "Move Can" avatar.
  - To record one: film 30–60 s, seated, front view, a plastic cup; save it as `e2e/fixtures/team_cup.mp4`; point a
    copy of `adlCamera()` at it.
- **The object detector is weak on spoons** (AP50 0.14) and on held objects. The spoon task anchors on the bowl.
- **Reminders do not wake a closed app** (no Web Push yet). Missed ones show on opening.
- **MUSED-I terms are unconfirmed** (IEEE DataPort). Only a derived envelope is shipped; this is flagged in LICENSES.
- **EMG over Serial/BLE is untested with hardware.** Only the simulator is tested.
- **Phone sensor:** reps are tested with synthetic events; the range has not been checked against a goniometer.
- **Pinch-based function tests** are unit-tested; the E2E uses touch only (no fake-camera clip of a pinching hand).
- **ADL in headless E2E runs at about 5 fps on the CPU.** There, a sub-second grasp is sometimes missed, so the E2E
  requires one complete move. The golden-clip unit tests require both moves at 3–30 fps. Real devices track on the GPU.
- **`arm.spec.ts` (Block 09)** can time out under heavy parallel camera load (1 of 2 full runs). Consider running the
  camera projects with fewer workers in Block 16.

## Next steps & what the team needs to decide
- **Record (with consent):**
  - a cup-to-mouth clip and a spoon clip (simulation label);
  - 10 labelled repetitions per exercise from 3–5 volunteers, for a webcam calibration study with interleaved
    complete and incomplete reps.
- **Therapist review:** the weak-hand task list, the swallowing and walking tips, the AAC tiles (local words such as
  "ibadah"), and the low-mood alert wording.
- **Decide:**
  - whether patients may see the personal score as a number (now words only);
  - the default abstain band;
  - whether caregivers may edit the AAC board from their own account (now: the patient's device or the patient's
    profile).
- **Next block:** 13 (AI coach).
