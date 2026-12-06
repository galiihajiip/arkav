# Credits

REGAIN builds on the work of others. The owners of the reference repositories below gave the team permission to use
and develop their work (evidence: `docs/permissions/`). Third-party datasets and models keep their own terms
(`docs/audit/LICENSES.md`).

| Source | Author / owner | Licence | Permission | What REGAIN uses |
|---|---|---|---|---|
| hand_ai-master (`references/repos/hand_ai-master`) | repo owner (see repo) | see `docs/audit/LICENSES.md` | Owner permission | Therapist-demo calibration → personal thresholds; hysteresis rep state machine (`reps.ts`, Block 07); palm-scaled spread/opposition metrics adapted in `packages/vision/src/hand.ts` (Block 08) |
| reach-and-rise-main | repo owner | MIT | Owner permission | 250 ms dwell rep cycle with reset on tracking gaps (Block 07); prescription versioning (`programmes`, Block 05); reach-and-pop game idea (`ReachPopGame`, Block 09) |
| game-based-rehab-system-main (CogniCare) | repo owner | see LICENSES.md | Owner permission | Reach and arm-raise game designs and personal-range calibration (Pop the Bubbles, Raise the Balloon) |
| MotionBridge-main | repo owner | see LICENSES.md | Owner permission | Motion amplification for weak movements (runner `amplify`, game cursor scaling) |
| mmc-upper-limb-main | repo owner | MIT | Owner permission | Alt Murphy measures (drinking task → hand-to-mouth, elbow flexion) as catalog sources |
| HTV-main | repo owner | see LICENSES.md | Owner permission | Exercise-definition-as-data schema (`packages/vision/src/exercises.ts`, `apps/api/app/catalog/exercises.json`); finger-spread exercise |
| Stroke_Rehab_System-main | repo owner | see LICENSES.md | Owner permission | Exercise catalog entries (shoulder_flexion, hand_to_mouth) and difficulty-level idea (catalog `levels`) |
| rehabitation-main | repo owner | see LICENSES.md | Owner permission | Upper-limb exercise definitions and compensation flags (catalog: shoulder_flexion/abduction) |
| Therapeutic-Hand-Rehab-Game-main | repo owner | see LICENSES.md | Owner permission | Dual-threshold pinch hysteresis and EMA cursor tremor damping, ported to `CatchGame` (`packages/vision/src/games.ts`) |
| rehab-glove-trainer-main | repo owner | see LICENSES.md | Owner permission | Healthy-hand reference averaged over takes (`ReferenceRecorder`) |
| telerehab-hand-therapy-main | repo owner | see LICENSES.md | Owner permission | Open/close and Butterfly Garden designs inspired `BloomGame`/`CatchGame` (original visuals); per-patient range calibration |
| neuros-rehab-main | repo owner | see LICENSES.md | Owner permission | Finger curl from joint angles (`handMath.ts` adapted in `packages/vision/src/hand.ts`); per-finger guidance from the healthy hand (`reference.ts`, `HandDiagram`); mouth exercise ideas (smile, lips to the side; Block 10) |
| Facial-Stroke-Recognition-main (StrokeCare AI) | repo owner | see LICENSES.md | Owner permission | Face quality guard (blur, light, head pose, several faces) and eye/brow/mouth asymmetry features, ported to `packages/vision/src/face.ts` and `ml/bench/face_features.py` (Block 10); its bundled Kaggle image set used for BM-FACE-1 |
| FP-codebase-repo-main | repo owner | see LICENSES.md | Owner permission | LOSO evaluation protocol; eyebrow exercise source (`face_eyebrows`, Block 10) |
| freefocusgames-main | repo owner | see LICENSES.md | Owner permission | Mechanics of visual search (Schulte-style grids), Stroop, sequence/digit memory and reaction-time logging, re-implemented for older users in `packages/cognition` (Block 12) |
| CogniCare (game-based-rehab-system-main) | repo owner | see LICENSES.md | Owner permission | Pattern-memory and find-the-target games, everyday-task steps (make tea, brush teeth, go out) adapted into `packages/cognition/src/content.ts` daily tasks with prerequisites (Block 12) |
| c-programming-games-main | repo owner | see LICENSES.md | Owner permission | Quiz/word-game concepts considered for sequence memory (no code ported) |
| remorehab-main | repo owner | MIT | Licence + owner permission | Mirror therapy: canvas copy of the working half across the midline with a soft seam, paced sets with beeps (`packages/vision/src/mirror.ts`, `apps/web/src/screens/Mirror.tsx`, Block 12) |
| mirror-hand-main | repo owner | see LICENSES.md | Owner permission | Mirror session script (choose the leading hand → mirrored sets → own turn → one comfort question → summary), strict per-side hand selection (Block 12) |
| mirror-therapy-main | repo owner | see LICENSES.md | Owner permission | Mirror-therapy concept (Unity VR; no code ported) |
| dysarthria-main, asr-dysarthria-main | repo owners | see LICENSES.md | Owner permission | Speaker-level evaluation protocol; speech task ideas (catalog: speech_vowel, speech_pataka); browser ASR with transformers.js (asr-dysarthria web app) informed `packages/speech/src/asr.ts` (Block 11) |
| stroke-compensation-transfer-eval-main | repo owner | see LICENSES.md | Owner permission | Compensation evaluation protocol reproduced in BM-PERS-1 (Block 03) |
| MediaPipe Tasks (`@mediapipe/tasks-vision` 1.3.0, `mediapipe` 1.3.0, official .task models) | Google | Apache-2.0 | Licence | On-device hand/pose/face landmarks and face blendshapes (`face_landmarker.task`, Block 10; ADR-0002) |
| Whisper base (ONNX q8 export by onnx-community, commit 27a07b4) | OpenAI / onnx-community | MIT (weights) / Apache-2.0 (export) | Licence | On-device speech recognition and known-text phrase scoring (Block 11, ADR-0014) |
| transformers.js (`@huggingface/transformers` 4.3.2), ONNX Runtime Web | Hugging Face / Microsoft | Apache-2.0 / MIT | Licence | Runs Whisper in the browser worker and the Node benchmark |
| Praat algorithms (Boersma 1993 pitch, intensity, harmonicity); syllable nuclei (de Jong & Wempe 2009) | P. Boersma & D. Weenink; N. de Jong & T. Wempe | Praat GPL (algorithms re-implemented from the papers/behaviour, no Praat code copied) | Citation | `packages/speech/src/acoustics.ts`; parselmouth (GPL) used only in the ML harness to make reference values |
| TORGO (Kaggle copy) | Rudzicz et al., University of Toronto | Research licence | Licence | BM-SPEECH-1 (Block 03), BM-ASR-1 / BM-PHRASE-1 (Block 11); results only |
| Annotated Facial Images for Stroke Classification (Kaggle) | dataset author (Elhanashy) | CC BY-SA 4.0 | Licence (attribution, share-alike for the data) | BM-FACE-1 benchmark (Block 10); 6-photo landmark parity fixture (numbers only) |
| VR-AOT: *A Virtual Reality Dataset to Support Hand Action Observation in Rehabilitation and Motor Learning Studies* (Sci Data 13:928, 2026, doi:10.1038/s41597-026-07252-w; data: Zenodo doi:10.5281/zenodo.15879945) | dataset authors | Data CC BY 4.0 (paper CC BY-NC-ND 4.0) | Licence (attribution) | 16 avatar videos (8 gestures × left/right), cropped and re-encoded at 360p in `apps/web/public/aot/`, and their MediaPipe landmarks in `packages/vision/src/aotLibrary.ts` (Block 12); gesture choice follows the paper's physiotherapist ratings; BM-AOT-1 arm results |
| VR-AOT "Move Can" clip (same dataset as above) | dataset authors | Data CC BY 4.0 | Licence (attribution) | ADL test clip `e2e/fixtures/vraot_move_can_right.mp4` (640×360 re-encode) and its landmarks/detections in `packages/vision/test/fixtures/adl_move_can.json.gz` (Block 12B) |
| MediaPipe Object Detector, EfficientDet-Lite2 int8 (COCO) | Google | Apache 2.0 | Licence | ADL object location (`apps/web/public/models/efficientdet_lite2_int8.tflite`, downloaded at build, SHA-256 pinned) |
| COCO val2017 annotations and images | COCO Consortium | Annotations CC BY 4.0; images under their Flickr licences | Evaluation only (not redistributed) | BM-OBJ-1 (160 images, local cache) |
| MUSED-I sEMG dataset (Khan et al., IEEE DataPort, doi:10.21227/04zq-yz45) | dataset authors | See IEEE DataPort terms (to confirm) | Derived numbers only | EMG simulator envelope `apps/web/src/emg/musedSim.ts` (stroke patient 1, 3-DOF, 20 Hz, 0–100) |
| Box and Block Test, Nine-Hole Peg Test | (clinical tests, concept only) | — | No material copied | On-screen app-based proxies `packages/vision/src/ftest.ts` |
| Upper-limb stroke exercise video dataset | dataset authors | see `docs/audit/DATASETS.md` (licence to be confirmed) | Team download | Benchmark (Block 03), golden test fixtures (derived landmarks only), catalog sources for the 4 live exercises |

## Libraries and assets in the PWA (Block 06)
| Source | Author | Licence | What REGAIN uses |
|---|---|---|---|
| Atkinson Hyperlegible Next (via @fontsource) | Braille Institute of America | SIL Open Font License 1.1 | Body font, self-hosted |
| Lucide icons (lucide-react) | Lucide contributors | ISC | Interface icons |
| Workbox | Google | MIT | Service worker precache, routing, caching |
| vite-plugin-pwa | Anthony Fu & contributors | MIT | Manifest + service worker build |
| openapi-typescript, openapi-fetch | Drew Powers & contributors | MIT | Typed API client |
| axe-core (@axe-core/playwright), Lighthouse | Deque Systems; Google | MPL-2.0; Apache-2.0 | Accessibility testing only (not shipped) |
| Anthropic Python SDK (`anthropic`) | Anthropic | MIT | Licence | Optional LLM provider for the M7 coach (`apps/api/app/services/llm/provider.py`, Block 13) |
| HTV (voice-led coach flow), neuros-rehab (adaptive next session), Stroke_Rehab_System (recommender and trajectory rules) | repository owners | Owner permission | Concepts only | Voice-coach phases and confirmations; rule-based progression/regression; the RF recommender was evaluated and **not** used (no outcome data; ADR-0017) |
| ReportLab | ReportLab Inc. | BSD | Licence | Bilingual PDF practice reports (`apps/api/app/services/pdf.py`, Block 14) |
| pywebpush, py-vapid | Mozilla Services contributors | MPL-2.0 (used unmodified) | Licence | Web Push delivery with VAPID (`apps/api/app/services/push.py`) |
| Okabe & Ito colour-universal-design palette | Okabe & Ito (2008) | Free to use | Citation | Basis of the colour-blind-safe chart tokens `chart1…4` |

