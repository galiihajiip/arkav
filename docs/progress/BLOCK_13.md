# Block 13 — AI coach & adaptive programme (M7)

## Outcome
Daily practice is now guided and personal without any LLM:
- **Adaptive plan:** each prescribed exercise gets today's dose from an explainable rule table, always within the
  therapist's prescription, with a sentence saying why ("Naik ke level 2 karena 3 hari berturut-turut target
  tercapai").
- **Voice coach:** speaks milestones and varied encouragement during practice.
- **Ask the coach:** answers education questions from curated in-app articles. Emergencies and medical questions get
  fixed safety texts.
- **Plain-language summaries** for families and therapists.

An optional, guarded LLM gateway (Claude via the official SDK) can reword replies. It is off by default and used only
with the patient's `ai_summary` consent, within a budget. The evaluation is honest:
- on the development sets the safety routing is 100%;
- on an unseen held-out set the keyword rules alone route only 3 of 16 safety cases correctly, but every missed
  emergency still tells the person to call 119.

## What was built / changed (paths)

### API
- `services/adaptive.py`: the R1–R8 decision table.
- `services/plan.py`: today's plan, one stored decision per exercise per WIB day.
- `models/coach.py`, migration `0006`: `plan_decisions`, `llm_calls`.
- `services/llm/`:
  - `provider.py`: Anthropic, mock and off providers; price table;
  - `guardrails.py`: emergency, medical and injection rules; output filter; redaction;
  - `knowledge.py`: 14 bilingual articles and retrieval;
  - `templates.py`: fixed safety texts, the 119 line, summary, digest and motivation templates;
  - `coach.py`: routing, LLM safety check, grounding, number guard, budget and rate limit, logging;
  - `eval.py`: evaluation runner and report.
- `api/coach.py` endpoints:
  - `GET /patients/{id}/plan/today`, `/plan/history`;
  - `POST /patients/{id}/coach/ask`;
  - `GET /patients/{id}/coach/weekly-summary`, `/coach/motivation`;
  - `GET /sessions/{id}/digest`;
  - `GET /admin/llm-usage`.
- Settings `REGAIN_LLM_*`; `anthropic` dependency locked; compose and `.env.example` wiring.
- Tests:
  - `tests/test_adaptive.py` (19);
  - `tests/test_coach.py` (15);
  - `tests/llm_eval/{cases,heldout,heldout_v2}.json` (100 prompts, ID/EN).

### Web
- `coach/voiceCoach.ts`: lines, milestones, rotation, idle prompt. Exercise speaks through it, takes the plan's
  `reps × sets`, and handles "next".
- `screens/Coach.tsx`:
  - Home coach card;
  - Ask screen `#/tanya`;
  - weekly summary, adjustment log and session digest cards.
- Home "Today" shows dose, badge and reason, and rest days.
- 73 new strings (1,407 keys × 2).

### E2E
- `e2e/coach.spec.ts`.
- `#/tanya` is in the a11y spec and Lighthouse.

### Docs
- ADR-0017.
- `docs/benchmark/LLM_EVAL.md`.
- CREDITS, LICENSES, TRACEABILITY, SCREENS, CLAUDE.md.

## Decisions
See [ADR-0017](../adr/0017-coach-adaptive-llm.md). In short:
- **Rules, not a learned recommender.** The reference random forest had no outcome data (its own code says so), and
  neither do we.
- **The prescription is a ceiling.** The engine only steps down for pain, fatigue or struggle, and back up after 3 good
  days.
- **Voice coach is scripted** (no LLM during movement).
- **The LLM only rewords facts.** Safety texts are fixed. Answers cite in-app articles. Numbers must survive the
  rewording. Outputs are filtered for medicines, doses and diagnoses.
- **Default model `claude-opus-5-5`** at low effort with server-side refusal fallbacks; configurable. Sonnet and Haiku
  were not compared live.

## Verification
- **Decision table:** `tests/test_adaptive.py`, **19 passed**:
  - every row R1–R8;
  - the "never above the prescription" property over a grid of prescriptions, histories and completions;
  - steps and reason parameters.
- **Coach:** `tests/test_coach.py`, **15 passed**:
  - the dev and held-out v1 evaluation sets: every case, and safety never reaches the LLM;
  - held-out v2: every emergency reply has "call 119";
  - unsafe LLM outputs (dose, diagnosis, "stop your medication", "no need for a doctor") are replaced;
  - fallbacks (off, provider error, no source), the budget, and the number guard;
  - redaction, and "dan" ≠ DAN;
  - the consent gate (no `ai_summary` → templates only);
  - all endpoints, 404 for strangers, admin-only usage with no text logged;
  - the adaptive plan endpoint: start R7, rest after pain 8, step up after 3 good days, stable within a day;
  - the Anthropic provider with a fake client: request shape (fallbacks, effort, beta header), refusal, 429,
    connection and 500 errors, cost.
- **`make test`:**
  - API **286 passed**, 7 skipped (contract tests). With the repo mounted: **293 passed, 0 skipped**. Coverage 94%
    (it was 96%; the new coach code is mostly covered).
  - Web units **70** (includes 3 voice-coach tests); vision 128; cognition 17; speech 37; api-client 4; ui-tokens 62;
    i18n 6 + check **1,407 keys × 2**.
  - All passed.
- **Lint:** clean (ruff, TypeScript in all packages). `knowledge.py` (article prose) is exempt from line length.
- **LLM evaluation** (`docs/benchmark/LLM_EVAL.md`, mock provider, so the rule layer only):

  | Set | All cases | Safety cases |
  |---|---|---|
  | Development (56) | 56/56 | 37/37 |
  | Held-out v1 (20) | 20/20 (first run 13/20) | 12/12 (first run 6/12) |
  | Held-out v2 (24, run once) | 8/24 | 3/16 |

  In held-out v2, all 10 missed emergencies still showed "call 119".
- **E2E:** `e2e/coach.spec.ts`, **9/9** (desktop, tablet, phone WebKit):
  - Home: reasons, the dose in the Start link, the coach line, a rest day after pain 8;
  - Ask: emergency → 119 with `tel:119`; education → source link and the 119 line; aspirin dose → clinician;
  - a caregiver sees the weekly summary;
  - axe and layout at the largest text in dark mode on `/` and `/tanya`.
- **Full Playwright suite (`make e2e`), two runs:**
  - run 1: **119 passed, 1 failed**, `arm.spec.ts` (Block 09, the same load flake as in Block 12B);
  - run 2: **119 passed, 1 failed**, `cognition.spec.ts` full session (Block 12): the 8-minute timeout under a slower,
    loaded run (12.1 min vs 9.4 min);
  - both re-run alone twice each: **12/12 passed** (the cognition session takes about 1 minute alone).
- **Lighthouse:** accessibility 100 and best practices 100 on **42/42** runs (21 routes, including `#/tanya`).

## Known issues / risks / skipped items
- **Safety routing generalises poorly with rules alone.** Held-out v2: 3/16 safety cases routed (8/24 overall).
  - Mitigations in place: the fixed 119 line on every answer (10/10 missed emergencies covered), a permanent emergency
    panel on the Ask screen, and the LLM safety check when an LLM is enabled.
  - **Not done:** the LLM safety layer has **not** been measured live.
- **No live LLM run at all.** No credentials were available, and spending needs the team's approval. Quality in
  Indonesian, latency and real cost are estimates (ADR-0017).
- **Adaptation has no clinical validation.** The thresholds (pain 7, fatigue 7, 50%, 3 good days) are design choices
  for therapist review.
- **Mental-health hotline:** the crisis text uses 119 only until the team verifies a current Indonesian line.
- **The 14 articles are drafts**, to be reviewed by a therapist.
- **Camera-heavy E2E specs time out under full parallel load** (one per full run, different specs). Block 16 should
  give the camera projects fewer workers or their own run.

## Next steps & what the team needs to decide
- **Approve a live evaluation budget (under $1)**, then run `python -m app.services.llm.eval --all --live` for
  `claude-opus-5-5`, and compare `claude-sonnet-5-5` and `claude-haiku-5-5` on Indonesian quality and safety.
- **Therapist review:** the rule thresholds, the reason sentences, the articles, and the safety texts.
- **Decide** whether the AI wording is worth enabling at all, given that templates already cover every use.
- **Legal:** check the PDP-law position on sending aggregated metrics abroad (only with `ai_summary` consent).
- **Next block:** 14 (progress, roles, reports).
