# BLOCK 15 — Module M9: Safety, BE-FAST, consent, privacy

Goal: the app is safe to put in front of a stroke survivor and their family. Implement `docs/08_SAFETY_PRIVACY_ETHICS.md`.

## Build
- **Emergency** always one tap away: BE-FAST guide (pictures + voice, ID/EN), one-tap call **119** (`tel:` link) and the
  caregiver's number, symptom-onset time recorder, "what to tell the operator" card. Works offline.
- **BE-FAST self-check** flow combining quick face (Block 10), arm drift (pose: both arms raised for 10 s, Block 09), and
  speech (repeat a sentence, Block 11) checks. Any concerning finding → escalation screen. Copy must avoid false
  reassurance; have it reviewed against clinical sources found in Block 01.
- **Pre/post-session symptom check** (pain scale with faces, fatigue, dizziness, chest pain, new weakness) that can stop a session.
- Standing-exercise gate (caregiver present), fall-safety tips, session time caps, rest prompts.
- **Consent centre**: granular consents (data processing, sharing with caregiver/therapist, media upload, LLM processing,
  research use) with plain-language explanations; withdraw anytime; data export and account deletion (UU PDP rights).
- Security review: OWASP ASVS-oriented checklist, dependency audit, secrets scan, CSP/HSTS headers, input validation,
  authz tests from Block 05, rate limits, backups. Document a threat model in `docs/security/THREAT_MODEL.md`.

## Acceptance
- Safety E2E tests: red-flag answers stop the session and show the emergency path; emergency reachable from every screen
  (automated check); works offline.
- Security checklist completed with evidence; no high/critical dependency vulnerabilities left unexplained.
Follow `prompts/_REPORT_FORMAT.md`.
