# 02 — PRD: REGAIN

Version 0.1 · Status: draft for Claude Code to refine (log changes in `docs/adr/` and the changelog at the bottom).
Priority labels: **P0** must work flawlessly in the demo · **P1** should ship · **P2** stretch / roadmap.

---

## 1. Problem

Stroke survivors need **many repetitions** of targeted exercises for months, but in Indonesia:
- therapists are few and concentrated in big cities; sessions are short, costly, and travel is hard
  for a hemiparetic elderly person;
- at home there is **no feedback**: the patient does not know if a movement was correct, and the
  family cannot tell if things are improving or getting worse;
- deficits span several domains at once (face, hand, arm, speech, cognition), yet consumer apps
  usually cover one, in English, with small text and fiddly controls;
- families often miss **warning signs of a recurrent stroke** (BE-FAST).

## 2. Users

| Persona | Description | Core need |
|---|---|---|
| **Pak Budi, 64, patient** | Right hemiparesis 3 months post-stroke, mild dysarthria, reading glasses, uses an Android phone, Bahasa Indonesia | Clear daily practice with voice guidance, big buttons, praise, visible progress |
| **Bu Sari, 38, caregiver (daughter)** | Works, checks in by phone, middle-tech literacy | Know whether father practised, see trends, get alerted on red flags |
| **Ns. Dimas / Ft. Rina, therapist** | Fisioterapis / terapis wicara at a puskesmas or RS | Assign programmes remotely, review objective metrics, export a report |
| **Self-check user** | Healthy older adult / family member | Quick BE-FAST education and face/arm/speech self-check with clear "call 119" guidance |

Accessibility context: presbyopia, tremor, one usable hand, fatigue, possible aphasia, low digital
literacy, shared or low-end devices, intermittent internet.

## 3. Product principles
1. **One big next step.** Every screen has one obvious primary action.
2. **Healthy side teaches the affected side.** Calibrate targets from the patient's own unaffected
   side and own baseline, not a population norm.
3. **AI where it is essential**: perception (pose/hand/face landmarks, speech), quality scoring,
   adaptation, and plain-language summaries. Rules where rules suffice.
4. **On-device first** for video; the server stores derived metrics only.
5. **Honest numbers.** Show confidence and "not measurable now (lighting/angle)" instead of fake precision.
6. **Never a diagnosis.** Screening and coaching only; escalate to humans.

## 4. Scope by module

Each module lists the goal, then capabilities. The **metrics and model choice are decided by the
benchmark (Block 03)**, not fixed here.

### M0 — Onboarding & profile (P0)
- Voice-guided or tap-guided setup: name, age, affected side, stroke date (optional), main difficulties,
  language, text size; caregiver/therapist invite via code or link.
- Camera & mic permission flow with picture instructions and a recovery path per OS/browser.
- Device check: lighting, distance, framing (live feedback "move back a little").
- Baseline assessment (short): one item from each available module.

### M1 — Hand & finger rehabilitation (P0)
- Exercises (at least): open/close fist, finger spread, thumb opposition (thumb to each fingertip),
  pinch-and-hold, wrist flexion/extension, finger tapping.
- Live 21-point hand tracking with smoothing; per-joint angles; ROM, rep count, hold time,
  smoothness, tremor estimate, speed.
- Healthy-hand reference capture and per-finger match score for the affected hand.
- Gamified variants (e.g., pinch-to-grab, butterfly/flower openness game).

### M2 — Upper limb & posture (P0)
- Exercises: shoulder flexion, shoulder abduction, elbow flexion/extension, reach forward / side,
  hand-to-mouth, lifting an object, sit-to-stand (P1).
- Pose tracking; joint angles; ROM; reps with dwell/hysteresis; **compensation detection**
  (trunk lean, shoulder hiking, trunk rotation) with gentle real-time cues.
- Seated mode by default; standing exercises only with a caregiver-present confirmation.

### M3 — Face (P0 screening, P1 exercises)
- **Facial asymmetry check** (smile, raise eyebrows, close eyes tight, puff cheeks, show teeth):
  left/right asymmetry indices, personal baseline, change-from-baseline alert.
- **Facial exercises** for central facial palsy with mirror feedback and side-by-side symmetry scoring.
- Quality guard: blur, lighting, head pose, multiple faces.

### M4 — Speech (P0 basic, P1 advanced)
- Exercises: sustained vowel "aaa", diadochokinesis "pa-ta-ka", reading short Indonesian/English
  sentences, naming pictures and completing sentences (aphasia-oriented, P1, LLM judges free answers).
- **Target-phrase practice**: the patient says a meaningful phrase (e.g. "aku sayang kamu", "saya mau minum") and gets an
  accuracy score (ASR match + pronunciation scoring per word/syllable), with the words that were unclear highlighted.
  Caution: ASR can mis-hear slurred speech or silently "correct" it; use constrained/forced-alignment scoring where
  possible and present the score as a practice indicator, not clinical accuracy.
- Metrics (language-agnostic first): speech rate, DDK rate & regularity, maximum phonation time,
  pause ratio, loudness/pitch variability; intelligibility via ASR match where the ASR supports the language.
- Dysarthria-likeness score **only if** benchmarked fairly (speaker-independent) and framed as a trend,
  not a diagnosis. Note: public dysarthria corpora (TORGO, UASpeech) are English; Indonesian transfer
  must be evaluated or the score hidden for Indonesian.

### M5 — Cognition (P1)
- Short, large-target games: pattern memory, target finding / visual search, Stroop (P2), sequence memory,
  daily-task sequencing (make tea, get dressed). Record accuracy, reaction time, errors.
- Port and adapt games from freefocusgames, CogniCare and others (owner permission obtained; see catalog).

### M6 — Mirror therapy & action observation (P1)
- **Mirror mode**: the camera feed is mirrored across the midline so the healthy limb appears as the
  affected one moving (2D), with paced sets.
- **Action observation**: watch a short reference movement (exemplar video or 3D avatar), imagine it,
  then perform it, with tracking comparing the attempt to the exemplar. Inspired by the VR-AOT dataset
  (Sci Data 2026, 33 upper-limb gestures) and the upper-limb exercise video dataset.

### M7 — AI coach & adaptive programme (P0 rules, P1 LLM)
- Daily plan generated from the therapist's prescription or a default programme; difficulty adapts to
  performance, fatigue and pain answers (progression/regression rules, explainable).
- Voice coach: TTS instructions in ID/EN, encouragement, "repeat", "stop", "next" voice commands.
- LLM (optional, behind a provider interface, with an offline template fallback): plain-language weekly
  summary for the caregiver, motivational messages, answers to education questions with strict medical
  guardrails and emergency escalation.

### M8 — Progress, reports & roles (P0)
- Patient: streak, "today vs first week" visuals, simple big charts.
- Caregiver: adherence, trends, alerts (missed days, sudden drop, red-flag answers).
- Therapist: patient list, programme assignment, per-session and per-rep metrics, CSV/PDF export.
- Consent-based sharing; role-based access.

### M9 — Safety & BE-FAST (P0)
- Always-reachable emergency button: call **119** (Indonesian emergency) and caregiver; BE-FAST guide
  (Balance, Eyes, Face, Arm, Speech, Time) with symptom-onset time recorder.
- Red-flag questions before and after sessions (chest pain, sudden headache, new weakness, dizziness,
  pain above a threshold) stop the session and show guidance.
- Fall-risk-aware design: seated defaults, warnings for standing tasks.

### M10 — Platform (P0)
- PWA installable; offline exercise mode with background sync.
- Accessibility per `05_ACCESSIBILITY_SPEC.md`: min font, auto scaling, auto ID/EN, dark/high-contrast,
  responsive, fullscreen camera.
- Docker Compose for the full stack; one command to run; seed and demo data.
- Demo mode with deterministic fake camera input for pitching.

### M11 — Therapist-calibrated personal models (P0 differentiator, see `10_IDEATION_DECISIONS.md`)
- Therapist records a few of the patient's movements and labels correct vs compensation; REGAIN fits a small per-patient
  classifier on angle/distance features, blended with population priors; abstains when uncertain and sends the feature
  recording for therapist review; retrains as the patient changes. Must be benchmarked against plain thresholds.

### M12 — ADL tasks with real household objects (P1)
- Lift an empty plastic cup to the mouth, use a spoon, move objects; pose + hand + object detection (cup/spoon/bowl).

### M13 — Extra therapy tools (P1/P2, from `10_IDEATION_DECISIONS.md`)
- Communication board (AAC, TTS) · rhythmic/melodic speech practice (pitch + beat) · "use your weak hand" daily task
  reminders · periodic on-screen function tests (box-and-block / peg-test style) · phone-on-arm motion sensing
  (DeviceMotion) · optional EMG game input (Web Serial/Bluetooth) · mood & fatigue journal · education/reminders for
  swallowing and walking (no automated scoring).

## 5. Out of scope (for now)
Wearables/EMG/IMU hardware (MUSED-I sEMG dataset is a P2 research note), VR headsets (Quest mirror
therapy is P2 inspiration), diagnosis/triage claims, payments.

## 6. Success metrics

| Area | Target (to validate in Block 03/15) |
|---|---|
| Tracking latency | ≥ 24 FPS on a mid-range laptop; ≥ 15 FPS on a mid-range Android phone; end-to-end feedback < 150 ms |
| Rep counting | MAE ≤ 1 rep per set on the exercise video dataset |
| Angle estimates | Reported with agreement stats vs a reference where available (Bland–Altman / ICC); no unvalidated "clinical" labels |
| Face asymmetry | Subject-independent AUC reported; personal-baseline change detection demonstrated |
| Speech | Speaker-independent balanced accuracy reported; language limitations disclosed in UI |
| Reliability | 0 unhandled errors in the scripted E2E journey across Chrome, Safari (iOS), and Edge |
| Accessibility | axe-core: 0 serious/critical; Lighthouse accessibility ≥ 95, PWA installable |
| Usability | First exercise completed in < 2 minutes from first open, without reading instructions |

## 7. Business sketch (to feed the Lean Canvas)
- Free for patients (core exercises); B2B2C via **puskesmas / RS / klinik rehabilitasi** subscriptions
  for the therapist dashboard and remote monitoring; partnerships with BPJS-linked providers, insurers,
  CSR; optional premium caregiver features.
- Cost drivers are low because inference runs on the user's device.
- Key metrics: weekly active patients, exercise adherence, therapist-reviewed sessions, improvement trends.

## 8. Open questions (Claude Code: research, then propose answers in ADRs)
- Best on-device pose/hand/face stack today in the browser (MediaPipe Tasks vs alternatives like
  RTMPose/RTMW via ONNX Runtime Web/WebGPU, MoveNet, etc.)?
- Best Indonesian-capable ASR for elderly/dysarthric speech (on-device vs server)?
- Which LLM provider and fallbacks, and how to guardrail medical content?
- Native wrapper needed for iOS camera fullscreen/background constraints, or is PWA enough?

## Changelog
- 0.1: initial draft from the setup pack.
- 0.2: team decided full scope; added M11–M13, target-phrase speech scoring, ideation decisions (doc 10).
- 0.3 (Block 01): open questions partly answered. Tracking: MediaPipe default, RTMPose-s/m challenger, large RTMW3D rejected
  for phones. Speech: known-text phoneme/GOP scoring instead of free ASR for target phrases. iOS: no true Fullscreen API and
  fragile getUserMedia in home-screen PWAs, so emulate fullscreen, keep one long-lived camera view, and evaluate a Capacitor
  wrapper later. Evidence: `docs/research/STATE_OF_THE_ART.md`.
