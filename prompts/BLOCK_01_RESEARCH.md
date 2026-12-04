# BLOCK 01 — State-of-the-art research sweep

Goal: before auditing our downloaded repos, know what the **current best** options are, so the audit compares them
against the real frontier and not only against each other. Today is late 2026; libraries move fast, so verify
versions and dates.

## Research questions (expand as you see fit)
1. **Browser/on-device body, hand, face tracking:** current MediaPipe Tasks Vision status and versions (Hand, Pose,
   Face Landmarker, blendshapes, GPU delegate), RTMPose/RTMW/RTMO via ONNX Runtime Web (WebGPU/WASM), TF.js models,
   any newer 2025–2026 models. Accuracy, FPS on phones, licence, Safari/iOS support, model size.
2. **Clinical kinematics from a single webcam:** validated measures for upper-limb stroke rehab (e.g. Alt Murphy
   drinking-task measures, SPARC/LDLJ smoothness, ROM, compensation indicators); what is trustworthy from 2D/3D
   monocular landmarks; recommended filtering (One Euro, Kalman).
3. **Facial palsy / asymmetry:** best current approaches with landmarks/blendshapes; public datasets & licences
   (YFP, AFLFP, MEEI, etc.); House–Brackmann / Sunnybrook automation literature.
4. **Speech after stroke:** dysarthria/aphasia assessment tasks (DDK, MPT, reading), acoustic feature sets
   (eGeMAPS), SSL-based detection, ASR for dysarthric and elderly speech, **Indonesian** ASR and TTS options
   (on-device and cloud), licences.
5. **Gamified/home stroke rehab evidence:** what increases adherence for older adults; mirror therapy and action
   observation evidence (cite e.g. the Cochrane mirror-therapy review referenced in `mirror-hand-main`, and the Sci Data
   2026 VR-AOT dataset paper in `references/papers/`).
6. **Accessibility for older adults & post-stroke users:** WCAG 2.2, aphasia-friendly design, one-handed design,
   voice UI for elderly Indonesians.
7. **PWA camera/mic realities in 2026:** iOS Safari fullscreen, getUserMedia in standalone PWAs, wake lock,
   background behaviour, WebGPU availability by platform.
8. **LLM coaching in health:** guardrail patterns, Indonesian-language quality, offline fallback; provider options.
9. **Indonesia context:** stroke burden data (SKI 2023, Riskesdas 2018), rehab workforce and access, BPJS coverage of
   rehab, telehealth regulation, UU PDP. These feed the proposal and pitch; cite primary sources.
10. **Competitive landscape:** start from the list in `docs/10_IDEATION_DECISIONS.md` (ReminiCare, Sync by Coglix Labs,
    HandRehab AI, neuros-rehab, Rehab Ranger, nyra therapy, Thai tele-rehab, Indonesian MediaPipe research) and extend it.
    Build a comparison table and verify the research-gap claims and statistics marked *(verify)* in that file.

## Deliver
- `docs/research/STATE_OF_THE_ART.md`: findings per question with sources (title, URL, date), and a short
  "implication for REGAIN" after each section.
- `docs/research/CANDIDATES.md`: shortlist of models/libraries per task to include in the Block 03 benchmark,
  beyond what our repos already use.
- `docs/preliminary/PROBLEM_FACTS.md`: verified facts and numbers for the proposal, each with a citation.
  Mark anything unverified clearly.
- Update `docs/02_PRD.md` open questions with what you learned (changelog entry).

Follow `prompts/_REPORT_FORMAT.md`.
