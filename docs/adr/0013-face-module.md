# ADR-0013: Face module (M3): personal-baseline asymmetry check and facial exercises

- Status: accepted
- Date: 2026-12-05

## Context
Block 10 asks for two things:
1. a quick, honest facial-asymmetry check that feeds the BE-FAST safety path;
2. facial rehabilitation exercises with mirror feedback and symmetry scoring.

The PRD requires a quality guard (blur, light, head pose, several faces). It also requires that no output is ever
presented as a diagnosis (`docs/08_SAFETY_PRIVACY_ETHICS.md`).

Repos that "detect stroke from a face photo" report high accuracy. Our BM-FACE-1 (see below) shows why such a number
cannot be trusted:
- the public image set has no person IDs;
- image properties alone (size, aspect) separate the classes with AUC 0.857.

## Options
- **A. Population classifier** ("stroke / not stroke" from one photo). Rejected:
  - The data cannot support it: there is source bias and no subjects.
  - A false "normal" result could delay a call to 119.
- **B. Asymmetry against a population norm** (a z-score against healthy faces). Rejected for the same reason. Natural
  facial asymmetry varies widely between people.
- **C. Change from the person's own baseline (chosen).**
  - Six guided expressions are recorded on good days.
  - Each new check is compared with the person's own history.
  - A large, consistent change is escalated.
  - The check never says "normal".

## Decisions
### 1. Features
The features follow the Facial-Stroke-Recognition design, ported to TypeScript and Python with a parity fixture.
- Landmarks are aligned on the inner-eye line and scaled by inter-ocular distance (IOD), so they are independent of
  distance and roll.
- Landmark asymmetries:
  - `brow`: brow height;
  - `eye`: lid opening;
  - `mouth_v`: mouth-corner height;
  - `mouth_h`: mouth-corner width;
  - `nasolabial`: ala–corner distance.
- Blendshape asymmetries (left vs right): `bs_smile`, `bs_blink`, `bs_brow`, `bs_frown`, `bs_cheek`.

On BM-FACE-1 the strongest single features are `mouth_v` (AUC 0.92) and `bs_frown` (AUC 0.92). The comparison uses
`KEY_FEATURES`.

### 2. Guided capture
- Six expressions: neutral, brows, eyes, smile, cheeks, pucker.
- Each step waits for its blendshape cue, or 7 s if the person cannot make the expression. The fallback is recorded
  as "unclear" and never blocks the check.
- After the cue, the face must be steady for 800 ms. Then the median of 12 frames is taken.

### 3. Quality guard
Issues the guard reports:
- no face;
- more than one face (`numFaces: 2`, so it can say "only you, please");
- face out of frame or covered (hair, headscarf);
- head turned (|yaw|) or tilted;
- too dark or blurry (64×64 luminance and Laplacian sampling every 500 ms).

While any issue is present, nothing is recorded, and the person sees the plain-language fix.

### 4. Comparison levels
| Level | Rule |
|---|---|
| `first` | No baseline yet. "Your face has been recorded as a starting point." |
| `similar` | Within the person's usual band. |
| `different` | max z ≥ 3. A warning with a BE-FAST link. |
| `much_different` | z ≥ 4 **and** a real-size change (≥ 0.06 IOD for landmarks, ≥ 0.15 for blendshapes) in at least 2 expressions. A call-119 button and the BE-FAST guide. |

How the comparison works:
- z is computed against the person's own history.
- Noise floors (landmark 0.012 IOD, blendshape 0.04) and a wider band when there are few checks stop a near-zero SD
  from making noise look like a change.
- The baseline learns only from `first`/`similar` checks (the last 10 per expression), so a droop is never absorbed
  into "usual".

### 5. Escalation
- A `much_different` result is synced as a face assessment (numbers only, with consent).
- It creates an **urgent `face_change` alert** for the care team (migration 0004).
- The result screen always says "this is not a diagnosis and cannot tell whether there is or is not a stroke".
- The face menu always offers "Sudden facial droop? Call 119 now", independent of any measurement.

### 6. Exercises
- Five blendshape movements: smile, eyebrows, close eyes, puff cheeks (v2 live; v1 planned stays as history) and lips
  to the side (v1).
- A 6 s self-calibration sets the person's rest and target; then the shared repetition state machine counts reps.
- Symmetry = weaker side ÷ stronger side (the side the person names, else the weaker per frame). It is shown as a meter
  and stored per rep.
- The view is mirrored like a mirror; sides are recorded as on the face.
- `FACE_MOVES` is snapshotted (`face_moves.snapshot.json`) and the API contract test checks catalog = engine, as for
  the other modules.

### 7. Privacy
- Face images are never stored or sent; only feature numbers are.
- The baseline lives on the device (`localStorage`).
- E2E tests replay landmark numbers, not photos. An identifiable photo candidate for a fake camera was rejected.

## Evidence
- BM-FACE-1: `docs/benchmark/BENCHMARK_REPORT.md` §10, `results/bm_face1/summary.json`.
- TS/Python parity: `packages/vision/test/face.test.ts`.
- E2E: `e2e/face.spec.ts` covers the first check, a repeat check in English, escalation with an alert, and the smile
  exercise with symmetry.

## Consequences
- The check needs one or more good-day checks before it can say anything beyond "starting point". This is by design.
- Real validation needs consented recordings of the same people over time (including simulated droop) and checks on
  glasses, headscarves and phone cameras. These are team to-dos (`docs/ui/DEVICE_CHECKS.md`).
