# Block 17 — Demo readiness, UI/UX hand-off, competition material, Hacking Day rebuild playbook

## Outcome
- **Demo:** REGAIN can be demonstrated in under 3 minutes from one page.
  - `make demo` starts the stack in demo mode with a synthetic story.
  - `#/demo` signs in to the right account and opens each screen with one tap.
  - A sample camera (a local clip through the real AI pipeline) is the fallback when the venue's camera or light
    fails.
- **Hand-off and material:** the designer has a technical hand-off, Figma-importable tokens and the full brief. The
  team has drafts for the proposal, Lean Canvas, wireframes and pitch.
- **Hacking Day:** the rebuild playbook is written. It covers models, algorithms, pitfalls, a 24-hour plan, prompts
  and questions for the Technical Meeting.

## What was built / changed (paths)

### Demo mode
- **API:** `api/demo.py`.
  - `GET /api/v1/demo` says whether demo mode is on.
  - `POST /api/v1/demo/login` signs in to a synthetic account; it answers 404 unless `REGAIN_DEMO_MODE=true`.
  - `config.demo_mode`, and the compose variable `REGAIN_DEMO_MODE`.
- **Seed story:** `seed.py` `_demo_story`.
  - Budi has a multi-module programme v2, emergency details, a therapist note and a 7-day journal.
  - Wati reported pain 8 yesterday, so she shows first in the therapist's triage.
- **Make:** `make demo` builds the sample clips, starts the stack in demo mode and seeds it.
- **Web:**
  - `screens/Demo.tsx`: the presenter page with 7 steps;
  - `app/demo.ts`: demo flag;
  - `camera/demoCamera.ts`: sample camera through `canvas.captureStream`; `useCamera` uses it when switched on;
  - badges in the top bar and on the camera stage; `demo.*` strings in ID and EN.
- **Tests:** `tests/test_demo.py` (off → 404; only synthetic accounts reachable), `e2e/demo.spec.ts` (full presenter
  path with the sample camera counting reps).

### Hand-off and competition material
- **UI/UX hand-off:** `docs/ui/HANDOFF.md`.
  - `docs/ui/tokens.studio.json`, written by `pnpm --filter @regain/ui-tokens export` (Tokens Studio / Figma
    variables).
  - `docs/ui/uiux_brief/` (the designer brief, now with the Block 15–17 status).
- **Competition material:**
  - `docs/demo/DEMO_SCRIPT.md`: minute by minute, mapped to the rubric, with a backup plan per failure and judge Q&A;
  - `docs/preliminary/PROPOSAL_DRAFT.md`, `LEAN_CANVAS.md`, `WIREFRAMES.md`, and the Lean Canvas brief
    `REGAIN_Brief_LeanCanvas.docx`;
  - `docs/final/PITCH_OUTLINE.md`.
- **Playbook:** `docs/final/HACKING_DAY_PLAYBOOK.md`.
- **Other docs:** ADR-0021; traceability updated for Blocks 15–17; `CLAUDE.md` commands.

## Decisions
- [ADR-0021](../adr/0021-demo-mode.md):
  - demo mode lives on the server and is off by default (no password in the web app);
  - the sample camera uses the real pipeline, not a recorded result;
  - the demo story is synthetic and relative to today.

## Verification
Final QA run with evidence: `docs/progress/FINAL_STATUS.md`. Block-specific: API `test_demo.py` 2/2; `e2e/demo.spec.ts` passed (presenter path, sample camera counting reps); the first full run found the DEMO badge pushing Emergency off-screen on phones (fixed by moving it below the top bar).

## Known issues / risks / skipped items
- **Sample clips for hand and arm** come from the exercise-video dataset, whose licence is unconfirmed. They are
  local only (`make exemplars`) and not committed. The avatar clips (CC BY 4.0) are the fallback. For the final, record
  consented team clips.
- **Proposal and Lean Canvas are drafts.** The team edits them. Numbers marked ⚠️ must be checked against primary
  sources before submission.
- **Pitch deck** is an outline only. The slides themselves are the team's work.
- **Baseline assessment** (onboarding step 8) and an **admin page for therapist verification** were not built.

## Next steps & what the team needs to decide
- Submit the preliminary material (Lean Canvas, proposal, video, originality letter) by the deadline in the guidebook.
- Fill `docs/qa/DEVICE_MATRIX.md` on at least 4 real devices.
- Ask the Technical Meeting questions (playbook §8).
