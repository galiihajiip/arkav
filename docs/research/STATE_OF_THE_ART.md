# State of the art (Block 01, 2026-12-04)

Method: targeted web searches (16 queries), reading result snippets and abstracts. Several questions need a deeper pass
in later blocks (marked **follow-up**). Facts for the proposal are in `docs/preliminary/PROBLEM_FACTS.md`; competitors in
`COMPETITORS.md`.

## 1. Browser/on-device tracking (hand, pose, face)
- **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) remains the standard for in-browser hand/pose/face landmarks: hand
  landmarks in image and world coordinates plus handedness; pose landmarker with lite/full/heavy; VIDEO running mode
  processes frames in order with `requestAnimationFrame`. Version numbers seen in mirrors conflict (0.10.35 on unpkg vs a
  1.2.3 README on jsDelivr; reference repos pin 0.10.32–0.10.34 and ^1.0.1). **Follow-up (Block 03):** read the npm registry
  and changelog, then pin one version. [npm](https://npmjs.com/package/@mediapipe/tasks-vision) ·
  [Hand Landmarker web guide](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js) ·
  [Pose Landmarker web guide](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js)
- **RTMPose / RTMW** (OpenMMLab): RTMW-l reaches 70.2 mAP on COCO-WholeBody (authors' claim, ahead of MediaPipe on hard sets).
  RTMPose-s already runs in the browser via ONNX Runtime Web (WASM), and RTMW3D runs WebGPU-first with a ~369 MB model.
  No head-to-head browser FPS/accuracy benchmark was found. [RTMW paper](https://arxiv.org/html/2407.08634v1) ·
  [Harvard MMLA RTMPose tool](https://mmla.gse.harvard.edu/tools/rtmpose/) · [RTMW3D tool](https://mmla.gse.harvard.edu/tools/rtmw3d)
- **Implication:** MediaPipe is the default for live on-device feedback (small, fast, proven in our repos). Benchmark RTMPose-s/m
  (ONNX Runtime Web) as a challenger for upper-limb accuracy, and possibly as a server-side "second opinion" for therapist
  review. A 369 MB model is unacceptable for elderly users' phones.

## 2. Clinical validity of webcam kinematics in stroke
- **Track-UL** (JMIR Rehab 2026): MediaPipe-based, 27 chronic stroke survivors, 4 functional tasks; 95% LoA vs Kinovea about
  −3 to +6° (shoulder) and −5 to +9° (elbow) in the lab, similar at home. Authors call it accurate and valid.
  [rehab.jmir.org/2026/1/e87128](https://rehab.jmir.org/2026/1/e87128)
- **MediaPipe reaching proof-of-principle** (JNER 2025, N = 7, 2D). [PMC12752325](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12752325/)
- **OpenPoint** (Sensors 2024): webcam + MediaPipe Hands pointing error correlates with robotic proprioception (r = 0.62, 16 patients).
  [mdpi 24/23/7434](https://mdpi.com/1424-8220/24/23/7434)
- **Compensation detection** (Frontiers Med 2025, 20 patients): raw-keypoint models ≈ 50% accuracy across people, > 90% within
  person; optical mocap data helps. [10.3389/fmed.2025.1645369](https://www.frontiersin.org/journals/medicine/articles/10.3389/fmed.2025.1645369/full)
- **Implication:** joint angles (shoulder/elbow) from one webcam are good enough for trends and feedback; compensation
  detection must be **personalised** (supports M11) and framed as coaching cues. Use `mmc-upper-limb`'s Alt Murphy measures
  and SPARC/LDLJ for smoothness (follow-up: check validity literature for SPARC with webcam data).

## 3. Facial palsy / asymmetry
- Reference repos implement landmark asymmetry features + classical ML (StrokeCare AI), mesh-image CNN with LOSO
  (FP-codebase), and document person-level leakage (stroke-detection). **Follow-up (Block 02/03):** dataset provenance (YFP,
  Kaggle/Roboflow facial palsy sets) and automated House-Brackmann/Sunnybrook literature.
- **Implication:** personal baseline + change detection is more defensible than a population classifier for an at-home app;
  any population classifier must be evaluated subject-independently.

## 4. Speech after stroke
- **Evidence:** smartphone speech therapy improved intelligibility in a pilot RCT (Kim et al., JMIR 2024; 32 completers;
  adherence 64%). Two larger trials registered (NCT05865106, NCT05877950). [JMIR](https://www.jmir.org/2024/1/e56417)
- **ASR on disordered speech is poor:** ~62% WER on dysarthric vs ~7% on healthy speakers (EasyCall); ASR "tries to recognise
  mumbling as words", i.e. the silent auto-correction risk. [arXiv 2104.02542](https://arxiv.org/pdf/2104.02542)
- **Indonesian ASR:** fine-tuned Whisper beat MMS on varied Indonesian speech styles (WER/CER) and speaking-style variability
  hurt most ([arXiv 2410.08828](https://arxiv.org/html/2410.08828v2)). A 2026 paper shows Indonesian ASR struggles with
  disordered speech and fine-tunes Whisper on synthetic disfluent data ([arXiv 2601.03727](https://arxiv.org/html/2601.03727v1)).
  For elderly Dutch speech, generic multilingual Whisper beat language/age-specific fine-tunes in one 2025 study.
- **Pronunciation scoring for a known target phrase:** Goodness of Pronunciation (GOP) uses forced alignment of the canonical
  text with an acoustic model's posteriors; recent CTC/wav2vec2 variants include segmentation-free GOP-SA and
  phonological-knowledge GOP using `wav2vec2-xlsr-53-espeak` (multilingual phonemes, so Indonesian is feasible).
  [GOP-SA arXiv 2507.16838](https://arxiv.org/html/2507.16838v3) · [Phonological GOP arXiv 2506.02080](https://arxiv.org/pdf/2506.02080) ·
  [Text-aware MDD arXiv 2206.07289](https://www.arxiv.org/pdf/2206.07289)
- **Implication for "aku sayang kamu" scoring:** do **not** rely on free ASR + edit distance alone (it auto-corrects slurred
  speech). Prefer **known-text scoring**: phoneme-level CTC posteriors / GOP against the target phrase's phonemes
  (Indonesian G2P is nearly phonemic, which makes this simpler), combined with acoustic features (rate, pauses, DDK).
  Report it as a practice indicator with a personal baseline. This becomes BM-PHRASE-1.

## 5. Evidence for the rehabilitation approach
- Mirror therapy: Cochrane 2018 (moderate improvement in motor function and ADL, uncertain quality); 2025 meta-analysis MD 1.79.
- Canadian Stroke Best Practices: VR may be considered as an adjunct; **mental imagery** strongly recommended, which supports the
  action-observation → imagery → execution module.
- Home exergaming not superior to conventional therapy for activity (Gelineau 2022), which justifies ADL tasks with real objects.
- Home VR training helps upper-extremity motor control (systematic review).
- Sources: see `PROBLEM_FACTS.md`.

## 6. Accessibility for older and post-stroke users
Not searched in depth this block; `docs/05_ACCESSIBILITY_SPEC.md` (WCAG 2.2, large targets, aphasia-friendly writing)
stands. **Follow-up (Block 06):** W3C WAI older-users guidance, aphasia-friendly UI studies, Indonesian elderly voice-UI studies.

## 7. PWA camera/mic reality on iOS (important constraint)
- **WebGPU is available in Safari since iOS 26.** [firt.dev iOS PWA notes](https://firt.dev/notes/pwa-ios/) ·
  [AppDeveloperMagazine](https://appdevelopermagazine.com/webgpu-in-ios-26/)
- **No true Fullscreen API on iPhone**; the status bar always stays visible. Fullscreen must be emulated (edge-to-edge
  layout, `100dvh`, standalone display).
- **getUserMedia in standalone (home-screen) PWAs has a long bug history**: streams stopping on route change, not working on
  some devices (2024), repeated permission prompts, and a GPU-process crash with live getUserMedia reported in Aug 2026.
  [WebKit 185448](https://bugs.webkit.org/show_bug.cgi?id=185448) · [WebKit 273938](https://bugs.webkit.org/show_bug.cgi?id=273938) ·
  [Apple forums 788518](https://developer.apple.com/forums/thread/788518)
- **Implication (ADR needed in Block 04/06):** on iOS, run camera exercises in a single long-lived view (no route change while
  the stream is live), test both Safari-tab and home-screen modes on real devices, and keep a fallback ("open in Safari").
  Consider a thin native wrapper (Capacitor) later if standalone camera stays unreliable.

## 8. LLM coaching
Not researched in this block. **Follow-up (Block 13):** provider comparison for Indonesian quality and safety, guardrail
patterns, cost. Current Claude models include `claude-sonnet-5-5` and `claude-haiku-5-5`; verify against current docs then.

## 9. Indonesia context
See `PROBLEM_FACTS.md`. Gaps still open: official physiotherapist ratio (Profil Kesehatan / SISDMK), BPJS coverage of
outpatient rehabilitation, telehealth regulation (Permenkes on telemedicine), UU PDP specifics for health data.

## 10. Competitive landscape
See `COMPETITORS.md`. Two names from ideation could not be verified ("Sync by Coglix Labs", "Rehab Ranger") and must not be
cited in the proposal.
