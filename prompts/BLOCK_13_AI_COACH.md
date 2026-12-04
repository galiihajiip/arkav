# BLOCK 13 — Module M7: AI coach & adaptive programme

Goal: a coach that makes daily practice feel guided and personal, adapts difficulty explainably, and turns metrics into
plain-language insight for patients, caregivers, and therapists, **safely**.

## Build
- **Adaptive programme engine** (rules first, explainable): progression/regression from performance, quality, fatigue,
  pain and adherence; respects therapist prescriptions as hard limits; every change has a human-readable reason
  ("Naik ke level 2 karena 3 hari berturut-turut 10 repetisi tercapai"). Unit-tested decision table.
  Consider whether a learned recommender (cf. Stroke_Rehab_System's RF recommender) adds value; justify with evidence or skip.
- **Voice coach**: scripted, localised instruction + encouragement library (ID/EN), spoken via the TTS abstraction,
  timed to rep phases; voice commands from Block 06.
- **LLM gateway** (server-side, provider-agnostic): research and pick a provider/model for Indonesian quality, safety, cost,
  latency (evaluate e.g. Claude `claude-sonnet-5-5` / `claude-haiku-5-5` and alternatives; check current docs). Uses:
  weekly caregiver summary, therapist session digest, motivational message, education Q&A.
  - Guardrails: system prompt with scope limits; input/output classification for emergencies (route to BE-FAST/119) and
    for medical-advice requests (defer to clinicians); no diagnosis, no medication advice; cite in-app education content;
    PII minimisation (send metrics, not names).
  - Deterministic **template fallback** when offline, over budget, or the provider fails; the UI never breaks.
  - Evaluation set: 50+ prompts (ID/EN) including adversarial and emergency cases, with expected behaviour; automated eval
    run in CI (mock) and on demand (live). Results in `docs/benchmark/LLM_EVAL.md`.
- Secrets via env; per-user rate limits; cost logging.

## Acceptance
- Decision-table tests green; LLM eval passes the safety cases 100% (emergency and medical-advice routing).
- Coach works fully with the LLM disabled.
Follow `prompts/_REPORT_FORMAT.md`.
