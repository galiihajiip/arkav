# BLOCK 17 — Demo readiness, UI/UX handoff, competition material, Hacking Day rebuild playbook

## 1. Demo mode (for the 5-minute pitch and video)
- `make demo`: seeded synthetic patient/caregiver/therapist with realistic multi-week history (labelled synthetic);
  a "presenter" path that runs the core story in < 3 minutes; deterministic fake-camera fallback toggle in case the venue
  camera/Wi-Fi fails; offline-capable.
- `docs/demo/DEMO_SCRIPT.md`: minute-by-minute script mapped to the final rubric (functionality 25%, AI 20%, theme 15%,
  business 15%, consistency 10%, pitching 15%), with backup plans for each failure.

## 2. UI/UX handoff
- `docs/ui/HANDOFF.md`: token catalogue, component inventory (Storybook link), screen inventory with states, copy files,
  accessibility bars, what can be changed freely vs what must stay (logic, a11y minimums).
- Export tokens in a format the designer can import (e.g. Tokens Studio JSON / Figma variables).

## 3. Competition material support (`docs/preliminary/` and `docs/final/`)
- Proposal inputs (≤ 10 pages text, Times New Roman 12, 1.5 spacing): executive summary, problem with cited facts,
  human-centred solution, AI implementation and why AI is essential, data plan, architecture, roadmap, feasibility,
  impact, business consistency with the lean canvas. Write drafts; the team edits.
- Lean Canvas draft (all 9 boxes) consistent with the PRD business sketch.
- Low-fidelity wireframe list/flows for the proposal appendix; screenshots of the working spike for the video.
- Pitch-deck outline for the final (required sections from the guidebook).
- Never invent numbers; cite or mark as projection.

## 4. Hacking Day rebuild playbook (most important)
The final product must be built during the 24-hour Hacking Day. Produce `docs/final/HACKING_DAY_PLAYBOOK.md`:
- What we learned that makes a rebuild fast: chosen models + exact versions + download URLs + licences; the minimal
  architecture; exercise definitions as data; the critical algorithms (rep FSM, smoothing, normalisation, asymmetry
  indices, acoustic metrics) summarised as specs and pseudo-code; pitfalls hit during the spike and their fixes.
- A 24-hour plan for 4 people with 4 commit checkpoints (every 6 hours), scope tiers (must/should/could), and cut lines.
- A sequence of fresh Claude Code prompts for the rebuild, each sized for ~1–2 hours.
- A list of questions to confirm with the committee at the Technical Meeting (what may be brought: docs, prompts, own
  fine-tuned weights, templates).

## 5. Final QA
Run everything: `make up` on a clean machine, full test suite, all golden journeys, Lighthouse/axe, device matrix spot-check.
Write `docs/progress/FINAL_STATUS.md`: what works, known issues, evidence. Tag the release.
Follow `prompts/_REPORT_FORMAT.md`.
