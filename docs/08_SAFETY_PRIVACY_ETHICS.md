# 08 — Safety, privacy, ethics

## Medical positioning
- REGAIN is a **rehabilitation companion and screening aid**, not a medical device; it does not diagnose. Every
  screening result reads like: "Ada perbedaan sisi kiri–kanan yang lebih besar dari biasanya. Ini bukan diagnosis.
  Jika muncul tiba-tiba, segera hubungi 119." Wording must be reviewed for both languages.
- Exercises come from established post-stroke programmes; cite sources in `docs/clinical/EXERCISE_SOURCES.md`.
  Recommend that programmes be confirmed by a therapist. Claude Code: research Indonesian guidance
  (PERDOSRI / Kemenkes) and international guidelines (e.g. AHA/ASA rehabilitation guidance) for exercise selection.

## Red flags → stop and escalate
Sudden face droop, arm/leg weakness, speech difficulty, vision loss, severe headache, loss of balance, chest pain,
shortness of breath, fainting, pain ≥ 7/10, a fall. The app stops the session, shows BE-FAST guidance, a one-tap
**119** call, and notifies the caregiver (if consented). Record onset time.

Any automated face/arm/speech change detection must **always** lead to the same human-centred escalation path, never
to "you are fine". False reassurance is the worst failure mode; design thresholds and copy accordingly.

## Privacy (Indonesia: UU No. 27/2022 Pelindungan Data Pribadi)
- Health data is specific personal data: explicit consent, purpose limitation, data minimisation, access and deletion rights.
- Video and audio stay on the device by default; the server stores derived metrics. Raw media upload only for an explicit,
  separate consent (e.g. sending a clip to the therapist), with retention limits.
- Encryption in transit (TLS) and at rest for the DB; secrets in env, never in git; audit log for therapist access.
- Roles: patient owns data; caregiver and therapist access only via patient-granted, revocable links.
- Demo/seed data is synthetic and labelled as such.

## Fairness & honesty
- Report model performance by subgroup where possible (sex, age band, skin tone, speech language).
- Disclose that speech models are trained on English and may not transfer to Indonesian; hide or flag scores accordingly.
- Never inflate metrics in the proposal/pitch; reproduce or cite.

## Licences & attribution
- The team has permission from the reference repos' owners to use and develop their work. Keep the evidence in
  `docs/permissions/` and list every reused source in `CREDITS.md` (source, licence, permission, what was used).
- Third-party datasets/models inside those repos keep their own terms: record them; non-commercial data is fine for the
  prototype and benchmarks but must be disclosed.
- The originality letter is still signed: the proposal should state which parts build on others' work (with permission)
  and which parts are the team's own contribution.
