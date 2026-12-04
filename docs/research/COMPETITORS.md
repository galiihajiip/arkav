# Competitive landscape (checked 2026-12-04)

| Product / project | What it does | Speech | Cognition | Language | Therapist | Personal model | ADL with objects | Status / source |
|---|---|---|---|---|---|---|---|---|
| **ReminiCare** (Hacking Day INCEPTION 2026) | Webcam arm reach (2 movements), rule-based trunk-lean/shoulder-hike cues, Indonesian voice, physio dashboard, Gemini summaries | ❌ | ❌ | ID | ✅ | ❌ (rules) | ❌ | Team-provided README; accuracy not measured, no user interviews |
| **neuros-rehab** | Voice-first coach for hand + face/mouth, healthy side sets target | Voice commands only | ❌ | 6 Indian languages | ❌ | Healthy-side target | ❌ | `references/repos/neuros-rehab-main` |
| **Rehab AI** (iOS App Store) | Phone camera watches movements, real-time form feedback (e.g. bicep curl, wrist flexion) for stroke survivors | ❌ | ❌ | EN | ❌ | ❌ | ❌ | [App Store](https://apps.apple.com/us/app/-/id6756828325). "Rehab Ranger" from ideation was **not found**; this is the closest match |
| **HKU SmartRehab** | Home rehab app, pose estimation, real-time feedback, therapist monitoring | ❌ | ❌ | Chinese/EN | ✅ | ❌ | ❌ | [HKU](https://stroke-en.med.hku.hk/smartrehab) |
| **EngageHealth** study | Patients record exercise videos for asynchronous therapist review | ❌ | ❌ | EN | ✅ | ❌ | ❌ | [Frontiers in Stroke 2024](https://www.frontiersin.org/journals/stroke/articles/10.3389/fstro.2024.1418298/full) |
| **Physiosmart** | Smartphone BlazePose joint angles + virtual coach for arm exercises | ❌ | ❌ | — | ? | ❌ | ❌ | [CEUR-WS Vol-3323](https://ceur-ws.org/Vol-3323/paper2.pdf) |
| **AI Stroke Rehab Assistant** (ICML 2025 workshop) | BlazePose rep counting + real-time feedback | ❌ | ❌ | EN | ❌ | ❌ | ❌ | [ICML 2025](https://icml.cc/virtual/2025/50501) |
| **EYAS Dual** (INTHETECH, Korea) | Webcam dual-task cognitive + motor rehab for dementia/stroke; RCT with 60 stroke patients | ❌ | ✅ | KO | ? | ❌ | ❌ | [Ubergizmo Sep 2026](https://www.ubergizmo.com/2026/09/could-your-webcam-help-with-dementia-and-stroke-rehab-this-startup-thinks-so/). "Sync by Coglix Labs" from ideation was **not found**; do not cite it |
| **Smartphone dysarthria therapy** (Kim et al., Korea) | App-based speech therapy, pilot RCT improved intelligibility | ✅ | ❌ | KO | ✅ | ❌ | ❌ | [JMIR 2024](https://www.jmir.org/2024/1/e56417) |
| **Indonesian research** (Rochim et al. JTIM 2024; Novi et al. Jurnal Integrasi 2026) | Mobile pose detection for remote physio progress; MediaPipe Hands hand-movement detection | ❌ | ❌ | ID | ? | ❌ | ❌ | [JTIM](https://journal.sekawan-org.id/index.php/jtim/article/download/415/271); [Jurnal Integrasi](https://jurnal.polibatam.ac.id/index.php/JI/article/download/11414/3710/42524) |
| **HandRehab AI / hand_ai, telerehab, rehab-glove-trainer** | Webcam hand exercises with calibration/thresholds | ❌ | ❌ | EN | ✅ (some) | Calibrated thresholds | ❌ | `references/repos/` |
| **nyra therapy** | Speech therapy after brain injury (from ideation) | ✅ | ? | EN | ? | ? | ❌ | Not re-verified in this block |

## Where REGAIN stands apart (claim carefully, never "first")
1. **Breadth in one Indonesian-first app**: hand + arm + face + speech + cognition + mirror/AOT + safety, ID/EN, for elderly users.
2. **Therapist-labelled per-patient models with abstention**, directly targeting the generalisation failure shown by
   Frontiers Med 2025 (~50% across people vs >90% within person). Others use rules or fixed/calibrated thresholds.
3. **ADL with real household objects** (cup, spoon), addressing the finding that exergaming does not beat conventional
   therapy for activity (Gelineau 2022).
4. **Indonesian speech practice with honest scoring** (target phrases, per-word feedback, personal baseline) where no
   Indonesian disordered-speech dataset exists.
5. **Family as co-therapist** with alerts and plain-language summaries.
