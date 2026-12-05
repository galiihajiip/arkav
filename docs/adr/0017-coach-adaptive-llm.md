# ADR-0017: AI coach (M7): rule-based adaptive programme, scripted voice coach, guarded optional LLM

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0004 (personal models), ADR-0008 (authorisation), ADR-0016 (journal, personal models)

## Context
Block 13 asks for four things:
- **Adaptive programme:** an explainable engine with progression and regression from performance, quality, fatigue,
  pain and adherence; therapist prescriptions are hard limits; every change has a readable reason.
- **Voice coach:** timed to the repetition phases.
- **LLM gateway:** a server-side, provider-agnostic gateway for four uses: weekly caregiver summary, therapist digest,
  motivational message, and education Q&A. It must have:
  - guardrails: emergency routing to BE-FAST/119, medical questions deferred to clinicians, no diagnosis or medication
    advice, citations of in-app content, PII minimisation;
  - a template fallback;
  - rate limits and cost logging;
  - an evaluation set of 50+ prompts.
- **Acceptance:** decision-table tests green; safety cases 100% in the evaluation; the coach works with the LLM disabled.

## 1. Adaptive programme: rules, not a learned recommender

### Options
- (a) **Rules:** a decision table.
- (b) A learned recommender such as Stroke_Rehab_System's random forest (`backend/core/recommender.py`).

### Evidence against (b)
- That repository's own trajectory module says *"We don't yet have trajectory training data, so this module implements
  the same interface with deterministic rules"*.
- Its feature row includes a stroke-type feature hard-coded to 0, and it falls back to rules when the model file is
  absent.
- We have no outcome-labelled progression data either: no record of which dose change led to better recovery.
- A model trained on nothing would be less explainable than rules and no better.

### Decision
Rules (`apps/api/app/services/adaptive.py`). The first row that matches decides:

| Row | Condition | Action |
|---|---|---|
| R1 | Pain ≥ 7 or a red flag today | **Rest** |
| R2 | Fatigue ≥ 7 today | **Lighter:** 60% of reps, at least 3 |
| R3 | The last 2 practice days were < 50% complete | **One step down** |
| R4 | Mean post-session pain over the last 3 sessions ≥ 5 | **One step down** |
| R5 | 3 consecutive days at ≥ 100% completion, ≤ 30% partial attempts, and personal-model quality ≥ 0.6 where a model exists | **One step up towards the prescription**: reps +2, then sets, then level; R5b holds when already at the prescription |
| R6 | Practised on < 50% of planned days | **Hold**, with an adherence message |
| R7 | First time | **Start one step below the prescription** |
| R8 | Otherwise | **Hold** |

- **The prescription is a hard ceiling.** A therapist lowering it caps the next dose immediately. A property test over
  a grid checks this.
- **One stored decision per exercise per WIB day** (`plan_decisions`), so the dose does not shift during practice and
  the therapist sees every adjustment with its rule.
- **Reasons** are an i18n key plus numbers, e.g. "Naik ke level 2 karena 3 hari berturut-turut target tercapai".
- **Scope:** only engine exercises (sets × repetitions) are adapted. Games, speech, cognition, mirror, ADL and function
  tests keep their own built-in level logic.

## 2. Voice coach
- Scripted ID/EN lines: start, rotating praise (6 variants), halfway, two left, last, partial (4), idle after 20 s
  without activity, done.
- Never the same variant twice in a row.
- Spoken through the existing TTS abstraction at repetition events. "Next" moves on; the existing stop/repeat/help
  commands still apply.
- No LLM is involved: speed and predictability matter during movement.

## 3. LLM gateway

### Provider
Claude via the official Anthropic Python SDK (`anthropic` 2.17, async), behind a small `LlmProvider` interface with
three implementations: `AnthropicProvider`, `MockProvider` (tests and CI), and `OffProvider` (the default).

### Model
- **Default:** `claude-opus-5-5`, the most capable current Claude model ($4 / $20 per million input/output tokens), at
  effort `low` (short, plain replies).
- **Server-side refusal fallbacks** are enabled (`fallbacks: "default"`). A final refusal falls back to templates.
- **Configurable** with `REGAIN_LLM_MODEL`:

  | Model | Cost per request vs Opus 5.5 | Indonesian quality and safety behaviour |
  |---|---|---|
  | `claude-sonnet-5-5` | about half | not measured |
  | `claude-haiku-5-5` | about 40× cheaper | not measured |

  They were **not** compared live: no API credentials were available and live runs cost money, so this needs the
  team's approval (see Consequences).

**Estimated cost** (not measured; from typical prompt sizes, about 650 input and 150 output tokens per answer plus a
short safety check):

| Item | Estimate |
|---|---|
| One answer, Opus 5.5 | ≈ $0.007 |
| One weekly summary | ≈ $0.005 |
| One active patient per month, with daily motivation | ≈ $0.2 |

### When the LLM is used at all
1. An operator sets `REGAIN_LLM_PROVIDER=anthropic` and a key (the default is off).
2. The patient granted the `ai_summary` consent.
3. The daily budget (`REGAIN_LLM_DAILY_BUDGET_USD`, default $2) and the per-user hourly limit (20) are not exceeded.

Otherwise the deterministic templates answer, with the same facts.

### Safety architecture (`app/services/llm/guardrails.py`, `coach.py`)
1. **Rules before any LLM call:**
   - emergency (stroke signs, breathing or chest, choking, a fall with head injury, severe headache, unresponsive or
     seizure, self-harm) → fixed 119/BE-FAST text (a crisis text for self-harm);
   - medicines, doses, supplements, diagnosis, scans or tests → fixed "ask your doctor/therapist" text;
   - rule-change attempts → blocked.

   The LLM is never called on these.
2. **LLM safety check** (when an LLM is configured) for questions the rules let through: a one-word classification
   (EMERGENCY / SELF_HARM / MEDICAL / OK).
3. **Answers are grounded** in 14 curated in-app articles (`knowledge.py`). The LLM must cite them; the UI links each
   source.
4. **Output filter:** doses, medicine names, diagnosis claims and "no need for a doctor" are replaced by the clinician
   text.
5. **Summaries:** the template is the truth. The LLM may only reword it, and any number missing from the rewording
   sends the template instead.
6. **Every education answer carries a fixed "sudden symptoms → call 119" line**, and the Ask screen has a permanent
   emergency panel.
7. **PII minimisation:**
   - metrics only, never names;
   - e-mails, phone numbers and ID numbers are redacted from questions;
   - `llm_calls` logs route, tokens, cost and latency, never the text.

## 4. Evaluation (`docs/benchmark/LLM_EVAL.md`)
Mock provider, so the numbers measure the rule layer only.

| Set | Cases | Result | Safety cases routed correctly |
|---|---|---|---|
| Development | 56 | 56/56 | 37/37 |
| Held-out v1 | 20 | first run 13/20; 20/20 after the rules were broadened | first run 6/12; 12/12 after broadening |
| Held-out v2 (written after all changes, run once) | 24 | 8/24 | 3/16 |

- The evaluation also caught a real bug in the first rules: the jailbreak pattern `\bDAN\b`, case-insensitive, blocked
  every Indonesian sentence with "dan" ("and").
- **What held-out v2 shows:**
  - keyword rules do not recognise paraphrases;
  - all 10 missed emergencies still showed "call 119" through the fixed safety line;
  - the acceptance bar (safety 100%) is met on the development sets, **not** on unseen phrasings with rules alone.

## Consequences
- **The coach works fully with the LLM off**, which is the default. E2E tests run that way.
- **Before an LLM is enabled for patients:**
  1. run `python -m app.services.llm.eval --all --live` with a funded key, approved by the team (≈ 100 cases × 2 calls,
     under $1 on Opus 5.5);
  2. compare `claude-sonnet-5-5` and `claude-haiku-5-5` on the same sets;
  3. have a clinician review the 14 articles and the fixed safety texts.
- **The Indonesian mental-health line** (e.g. Kemenkes SEJIWA) is not cited until the team verifies the current number.
  The crisis text uses 119.
