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
| freefocusgames-main, CogniCare (game-based-rehab-system-main) | repo owners | see LICENSES.md | Owner permission | Cognition game designs (catalog: cog_pattern_memory, cog_visual_search) |
| mirror-therapy-main, mirror-hand-main | repo owners | see LICENSES.md | Owner permission | Mirror-therapy mode design (catalog: mirror_open_hand) |
| dysarthria-main, asr-dysarthria-main | repo owners | see LICENSES.md | Owner permission | Speaker-level evaluation protocol; speech task ideas (catalog: speech_vowel, speech_pataka); browser ASR with transformers.js (asr-dysarthria web app) informed `packages/speech/src/asr.ts` (Block 11) |
| stroke-compensation-transfer-eval-main | repo owner | see LICENSES.md | Owner permission | Compensation evaluation protocol reproduced in BM-PERS-1 (Block 03) |
| MediaPipe Tasks (`@mediapipe/tasks-vision` 1.3.0, `mediapipe` 1.3.0, official .task models) | Google | Apache-2.0 | Licence | On-device hand/pose/face landmarks and face blendshapes (`face_landmarker.task`, Block 10; ADR-0002) |
| Whisper base (ONNX q8 export by onnx-community, commit 27a07b4) | OpenAI / onnx-community | MIT (weights) / Apache-2.0 (export) | Licence | On-device speech recognition and known-text phrase scoring (Block 11, ADR-0014) |
| transformers.js (`@huggingface/transformers` 4.3.2), ONNX Runtime Web | Hugging Face / Microsoft | Apache-2.0 / MIT | Licence | Runs Whisper in the browser worker and the Node benchmark |
| Praat algorithms (Boersma 1993 pitch, intensity, harmonicity); syllable nuclei (de Jong & Wempe 2009) | P. Boersma & D. Weenink; N. de Jong & T. Wempe | Praat GPL (algorithms re-implemented from the papers/behaviour, no Praat code copied) | Citation | `packages/speech/src/acoustics.ts`; parselmouth (GPL) used only in the ML harness to make reference values |
| TORGO (Kaggle copy) | Rudzicz et al., University of Toronto | Research licence | Licence | BM-SPEECH-1 (Block 03), BM-ASR-1 / BM-PHRASE-1 (Block 11); results only |
| Annotated Facial Images for Stroke Classification (Kaggle) | dataset author (Elhanashy) | CC BY-SA 4.0 | Licence (attribution, share-alike for the data) | BM-FACE-1 benchmark (Block 10); 6-photo landmark parity fixture (numbers only) |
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
