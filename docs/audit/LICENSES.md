# Licences & reuse (Block 02, 2026-12-04)

**Team decision:** the owners of all reference repos gave permission (private chat) to use and develop their work.
Evidence goes in `docs/permissions/`. This file records the licence each repo carries so `CREDITS.md` is accurate,
and flags **third-party** data/models whose terms come from someone other than the repo owner.

## Repo licences (as found)
| Licence found | Repos |
|---|---|
| MIT (LICENSE file) | Hand-Rehab-AI, mmc-upper-limb, reach-and-rise (also `package.json`), remorehab, stroke-compensation-transfer-eval |
| GPL-3.0 | seq2seq_hrar |
| AGPL-3.0 (README badge) | freefocusgames |
| "Evaluation and presentation" licence, all rights reserved | telerehab-hand-therapy |
| CC BY 4.0 (stated in README for code) | intellirehabds |
| Non-commercial EULA (database) | AFLFP (the repo holds only the EULA) |
| No licence file | all other 25 repos |

With owner permission, all of the above may be reused in REGAIN. Credit every reused file in `CREDITS.md`
(source repo, owner, licence, what was taken).

## Third-party items inside repos (owner permission does NOT cover these)
| Item | Found in | Terms to respect |
|---|---|---|
| MediaPipe `.task` models (hand_landmarker, pose_landmarker_full, face_landmarker) | HTV, Hand-Rehab-AI, Therapeutic-Hand-Rehab-Game, game-based-rehab-system, rehab-glove-trainer, rehabitation, Facial-Stroke-Recognition | Google MediaPipe model cards (Apache-2.0 framework; check each model card). Prefer downloading fresh copies from Google's official URLs in our pipeline |
| `jmaczan/wav2vec2-large-xls-r-300m-dysarthria(-big-dataset)` | asr-dysarthria | Hugging Face model card licence; trained on TORGO/UASpeech, so their terms apply |
| `facebook/hubert-base-ls960`, WavLM Base | Dysarthic-Speech, dysarthria-main | Model card licences |
| Face images "Kaggle Clinical Dataset (Annotated Facial Images for Stroke)" | Facial-Stroke-Recognition | Kaggle dataset licence (unknown; find it). Contains faces → treat as sensitive, do not redistribute |
| AFLFP, YFP | FP-codebase (expects them) | AFLFP non-commercial EULA by request; YFP terms from its authors |
| TORGO, UASpeech | dysarthria repos, our `archive-3` | Original corpus terms |
| REHAB24-6, Human3.6M, MoVi, TotalCapture | mmc-upper-limb (expects them) | CC BY-NC / academic licences |
| Toronto Rehab Stroke Pose | TRSPD, our `trsp/` | Dataset terms (Kaggle/authors) |
| ElevenLabs, Gemini, TigerData, R2/S3 integrations | HTV server | Commercial API terms; require our own keys |
| `cloudflared.exe` binary | Stroke_Rehab_System | Do not reuse the bundled binary; download from Cloudflare if ever needed |
| Remotion | HTV (`package.json` name "remotion") | Remotion has its own company licence for some uses; check before shipping Remotion code |
| Fonts, sounds (mp3/wav), icons | freefocusgames (181 mp3), HTV (`ASSET_CREDITS.md`), mirror-therapy (wav) | Each asset's own licence; check `ASSET_CREDITS.md` before reuse |

## Datasets used directly by REGAIN (Blocks 03–11)
| Dataset | Where REGAIN uses it | Terms status | What is distributed |
|---|---|---|---|
| Upper-limb stroke exercise video dataset (491 clips, 4 exercises; faces blurred by the authors where visible) | Benchmarks (Block 03); golden tests (Blocks 07–09, landmarks only, git-ignored cache); E2E fake cameras (git-ignored y4m); optional exemplar videos (`make exemplars`, Block 09) | **Licence to be confirmed with the authors** (team to-do) | Committed: derived landmark fixtures (16 clips, numbers only) and 4 action-observation exemplars as landmark numbers (`aotLibrary.ts`, Block 12, shown as a line figure). Not committed or deployed: videos, y4m, exemplar mp4 (local use only until the licence is confirmed) |
| Toronto Rehab Stroke Pose (TRSP), Kinect joints | BM-PERS-1 (Block 03), compensation-cue benchmark and parity fixture (Block 09, `packages/vision/test/fixtures/comp_parity.json`) | Research dataset; check its terms before any redistribution | Committed: a parity fixture of 3 trials projected to 2D (shoulders + head, numbers only). Flag: confirm redistribution is allowed |
| TORGO (Kaggle copy) | BM-SPEECH-1 (Block 03); BM-ASR-1 / BM-PHRASE-1 (Block 11) | Research licence (University of Toronto) | Results only. `docs/benchmark/results/bm_asr1/utterances.csv` contains TORGO prompt texts (the read stimuli) and Whisper transcripts, no audio. Flag: confirm quoting prompt texts is fine, else drop the two text columns |
| Speech fixtures (`packages/speech/test/fixtures/*.wav`) | Acoustic-metric unit tests, fake microphone in E2E | Made by REGAIN with Praat (KlattGrid, built-in eSpeak); eSpeak/Praat are GPL programs, their output audio is not covered | Committed (5 short synthetic files, no person) |
| macOS system voices (Damayanti, Samantha) | Local-only E2E speech items and the synthetic Indonesian/English benchmark set | Apple software licence: output generated locally for testing | Not committed or deployed (git-ignored `e2e/.cache/speech`, `ml/cache/tts`) |
| VR-AOT (Zenodo 10.5281/zenodo.15879945; Sci Data 2026) | Action-observation exemplars (Block 12): avatar videos and landmarks; BM-AOT-1; E2E avatar camera (flipped, git-ignored y4m) | Dataset record: **CC BY 4.0** (attribution). The article itself is CC BY-NC-ND 4.0: no text or figures from it are copied | Committed and deployed: 16 cropped 360p clips `apps/web/public/aot/*.mp4` (modified: crop, scale, re-encode; credited in CREDITS.md and on the watch screen) and landmark numbers in `packages/vision/src/aotLibrary.ts` |
| VR-AOT "Move Can" clip | ADL golden sequence and E2E fake camera (Block 12B) | CC BY 4.0 | Committed: `e2e/fixtures/vraot_move_can_right.mp4` (re-encoded 640×360, credited) and derived landmarks/detections (test fixture). Not deployed in the app |
| EfficientDet-Lite2 int8 (MediaPipe Object Detector, COCO-trained) | ADL object location in the browser | Apache 2.0 (model); COCO-trained weights | Downloaded at build from Google's model bucket (SHA-256 pinned), served by our origin |
| COCO val2017 | BM-OBJ-1 evaluation only | Annotations CC BY 4.0; images keep their Flickr licences | Cached locally (`ml/cache/coco`, git-ignored); **not redistributed** |
| MUSED-I sEMG (IEEE DataPort) | EMG simulator (Block 12B) | IEEE DataPort terms: **to confirm before a public release** (flag) | Only a derived 20 Hz envelope (~1,500 numbers) is committed in `apps/web/src/emg/musedSim.ts`; raw recordings stay in `references/` |
| Annotated Facial Images for Stroke Classification (Kaggle, Elhanashy; bundled in Facial-Stroke-Recognition-main) | BM-FACE-1 (Block 10); face parity fixture `packages/vision/test/fixtures/face_parity.json`; E2E landmark replay | CC BY-SA 4.0: attribution required; derived data shared alike | Committed: MediaPipe landmark/blendshape numbers for 6 photos (attributed in the fixture `source` and CREDITS; CC BY-SA applies to that fixture). No images committed or deployed. Flag: the photos show real people; the fixture holds no pixels, and a photo of an identifiable public figure was rejected as a fake camera |

## Rules for REGAIN code
- Reused code keeps a header comment: `// Adapted from <repo> (<owner>), <licence>, used with permission.`
- Models are downloaded by script from official sources with checksums; we do not copy binary model files out of repos.
- Face/voice datasets are used for benchmarking only and never bundled into the app.

## Block 13 (M7 coach)
| Item | Use | Terms | Notes |
|---|---|---|---|
| `anthropic` Python SDK 2.17 | Optional LLM calls from the API server | MIT | Locked in `apps/api/requirements.lock` |
| Claude API (Anthropic) | Optional wording of coach replies and summaries | Anthropic commercial terms / usage policies | Off by default. Only aggregated metrics and redacted questions are sent, only for patients who granted `ai_summary`; check data-processing terms and Indonesian PDP law obligations (cross-border transfer) before enabling in production |

## Block 14 (M8 reports and notifications)
| Item | Use | Terms | Notes |
|---|---|---|---|
| reportlab 5.1 | PDF reports | BSD | Core PDF fonts only (no font files shipped) |
| pywebpush 2.5, py-vapid 1.9 | Web Push | MPL-2.0 | Used as unmodified libraries (file-level copyleft applies only if their files are modified) |
| pypdf 7 | Tests only (parse generated PDFs) | BSD | Not deployed |
| Browser push services (Google FCM, Mozilla autopush, Apple) | Delivery of generic notices | Each vendor's terms | Payload is generic text; no health data leaves in a notification |

