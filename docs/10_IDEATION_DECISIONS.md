# 10 — Ideation decisions (carried over from the team's brainstorming)

This file records what the team already decided while choosing the idea, so Claude Code builds the right product.
Numbers marked *(verify)* came from quick web searches during ideation; confirm them against primary sources before
they go into the proposal or pitch.

## Name & positioning
- **REGAIN**: *Rehabilitation with Exercise Guidance and AI for Neuro-recovery*.
- Tagline: **"Regain what matters."** (Avoid lines that promise full recovery.)
- Subtitle for the proposal: *REGAIN: AI-Guided Home Rehabilitation for Stroke Survivors*.
- Wording rule: never "membuat pulih / menyembuhkan". Use "membantu penyintas stroke melatih kembali kemampuannya di
  rumah" / "helps stroke survivors retrain their abilities at home".

## Narrative
> Pulang dari rumah sakit bukan akhir pemulihan. Di rumah, penyintas stroke sering harus berlatih tanpa tahu gerakannya
> sudah benar atau belum, dan keluarga bingung cara membantu. REGAIN adalah pendamping latihan yang melihat, mengoreksi,
> dan mencatat perkembangan, dengan program yang tetap ditentukan terapis.

Philosophy: restore **independence and dignity** through small meaningful acts: holding a spoon, lifting a glass,
speaking to family ("aku sayang kamu"), touching loved ones.

Core loop: **baseline assessment → therapist sets programme → daily gamified practice → real-time voice/visual correction
→ progress tracked → therapist adjusts the programme.** Family is the companion throughout.

## Scope decision
The team chose the **full vision** (all modules), not a narrowed MVP. Build everything in the PRD. In the proposal, show
the full journey and a staged roadmap so judges also see feasibility:

| Stage | Content | Patient goal |
|---|---|---|
| 1 | Hand, fingers, arm (ADL: eat & drink independently) | Makan dan minum sendiri |
| 2 | Face & speech | Berkomunikasi lebih jelas |
| 3 | Memory, attention, vision (neglect) | Lebih mandiri beraktivitas |
| 4 | Balance (supervised only) | Bergerak lebih aman |

## Disability map → what the app does
| Impairment | In-app practice | Technology |
|---|---|---|
| Arm weakness | Reach forward/side, elbow flex, shoulder raise, hand-to-mouth | Pose landmarks |
| Hand & fingers | Open/close fist, thumb-to-each-finger, pinch, forearm rotation, wrist | Hand landmarks |
| Posture | Sit upright, seated weight shift | Pose |
| Face | Smile, pucker, puff cheeks, raise brows; left/right comparison | Face landmarks / blendshapes |
| Slurred speech (dysarthria) | "pa-ta-ka", sustained "aaa", read sentences, **say a target phrase (e.g. "aku sayang kamu") and get an accuracy score** | Web Audio features + ASR + pronunciation scoring |
| Word finding (aphasia) | Name the picture, complete the sentence | ASR + LLM judging the answer |
| Memory & attention | Sequence recall, card matching, multi-step instructions | Web games |
| Vision / neglect | Find objects on both sides of the screen; log left vs right misses | Web game + reaction time |
| Mood & fatigue | Mood/fatigue journal shared with family/therapist | Form + charts |
| Daily activities | Lift an empty plastic cup to mouth, move objects, use a spoon | Pose + Hands + object detection |
| Swallowing, walking | **Education and reminders only, no automated scoring** (choking/fall risk) | Content |
| Numbness, pain, continence | Log and forward to health workers | Form |

## Extra features found in deeper research (include them)
| Feature | How | Tech |
|---|---|---|
| Virtual mirror therapy | Healthy hand mirrored so the weak hand appears to move | Video + Canvas, Hand Landmarker |
| Watch → imagine → do (action observation) | Watch a movement video, imagine, then attempt; compare | Video + voice guidance + trajectory compare |
| Rhythmic / melodic speech practice | Sentences trained with pitch and beat (melodic-intonation style, for some aphasia) | Web Audio pitch detection |
| "Use your weak hand" reminders | Daily task list using the affected side (constraint-induced spirit) | Notifications + log |
| Periodic function tests | On-screen versions of moving/placing small objects (Box-and-Block / peg-test style) | Hand Landmarker + timer |
| Communication board (AAC) | Tap pictures like "haus", "sakit"; the app speaks | TTS |
| Phone as motion sensor | Phone strapped to the arm measures movement | DeviceMotion API |
| Muscle sensor (optional) | Weak muscle activity drives a game | EMG via Web Serial/Bluetooth (needs hardware; MUSED-I data) |
| Adaptive difficulty | Adjusts to results within therapist limits | Rules or a small model |
| Family companion | How to help with exercises, danger signs | LLM with curated sources |

Evidence notes *(verify)*: Canadian stroke best-practice guidance recommends visual/auditory feedback during arm training
and allows mirror therapy to be considered; VA/DoD gives mirror therapy a weak recommendation; a pilot found a phone speech
therapy app improved intelligibility in dysarthria; a review of 8 RCTs (392 participants) found home VR training helpful for
the upper limb, while game-therapy evidence overall is rated low certainty. Present as "promising approach", not proof.

## Competitors & state of the art (to beat, not ignore)
> **Block 01 correction:** "Sync by Coglix Labs" and "Rehab Ranger" could not be found; do not cite them. Use the verified
> table in `docs/research/COMPETITORS.md` (Rehab AI, HKU SmartRehab, EYAS Dual, Kim et al. speech app, Indonesian studies).

ReminiCare (Hacking Day INCEPTION 2026: Next.js + MediaPipe Pose + Supabase + Gemini, rule-based compensation, only
2 movements, no speech, accuracy not measured, no therapist/family interviews) · Sync by Coglix Labs (webcam motor, speech,
cognitive for stroke) · HandRehab AI · neuros-rehab (voice-first hand/face/mouth, 6 Indian languages) · Rehab Ranger
(real-time exercise coaching) · nyra therapy (speech after brain injury) · a Thai tele-rehab system (hand tracking +
rules + LLM + dashboard) · Indonesian research on MediaPipe post-stroke apps (Kotlin).
So webcam + MediaPipe + voice + local language + LLM + dashboard are **not** differentiators by themselves.

## Research gaps REGAIN targets
1. **Generalisation to new patients is poor.** Verified (Frontiers Med 2025, 20 stroke patients): webcam keypoint models
   ≈ 50% accuracy across people vs > 90% within person. (The earlier "0.83–0.95 vs 0.43–0.63" figure was not re-found.) Brief per-patient threshold calibration did not rescue
   it (`stroke-compensation-transfer-eval`).
2. **Game practice may not transfer to daily activities.** A meta-analysis found home exergaming not better than
   conventional therapy for ADL *(verify)*.
3. **Fingers are hard.** MediaPipe errors are larger at middle finger joints; hand-compensation detection with MediaPipe was
   judged unreliable in one study *(verify)*.
4. **No Indonesian dysarthria/aphasia dataset** was found.

## Differentiator to build and test (hypothesis, compare against plain thresholds)
- **Therapist-in-the-loop personal models**: the therapist records several of the patient's movements and labels correct vs
  compensation; REGAIN trains a small per-patient model (e.g. k-NN / logistic regression on angle/distance features),
  combined with population priors; it **abstains** (no score) when uncertain and sends the feature recording to the therapist;
  it updates as the patient's ability changes.
- **ADL-goal training with real household objects** (empty plastic cup, spoon) in Indonesian daily-life context.
- **Indonesian-first speech practice** with honest scoring and a personal baseline instead of population norms.
- **Family as co-therapist**: caregiver guidance, alerts, and summaries.
Do not claim "first in Indonesia". Benchmark the personal model vs generic thresholds (Block 03) and report honestly.

## Data story for judges
1. Pre-trained models (MediaPipe hand/pose/face, ASR) so nothing is trained from scratch.
2. Public datasets for reference and evaluation (see catalog: REST-HANDS, upper-limb exercise videos, TRSP, KIMORE,
   IntelliRehabDS, YFP, TORGO, RAWDysPeech, AphasiaBank, Roboflow sets).
3. Own recordings: 5–10 consenting volunteers doing correct and deliberately wrong movements, labelled by a
   physiotherapist; measure rep counting, error detection, feedback latency.
Honest line: volunteers are not stroke patients; clinical trials are on the roadmap.

## Statistics gathered *(verify before use)*
- Stroke prevalence 8.3 per 1,000 (SKI 2023).
- Kemenkes (Jul 2026): leading cause of death, ~337,000 deaths/year; officials have cited 300,000–350,000 → write as a range
  (see `docs/preliminary/PROBLEM_FACTS.md`).
- ~80% of survivors have one-sided weakness (Singapore source, not Indonesian data).
- Thrombolysis golden period: 4.5 hours from symptom onset.

## Team to-dos outside code
- Interview at least 1 physiotherapist / speech therapist and 2 caregivers; use them to validate exercises and UX.
- Competitor comparison table (≥ 3 competitors) for the proposal.
- Business: who pays (e.g. clinics subscribe per active patient; free core for families).
- Keep written evidence of the repo owners' permissions (see `docs/permissions/`).
