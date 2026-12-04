# Benchmark candidates for Block 03

| Task | Baseline (from our repos) | Challengers | Notes |
|---|---|---|---|
| Hand landmarks (live) | MediaPipe Hand Landmarker (tasks-vision, pinned after npm check) | RTMW hand keypoints via ONNX Runtime Web (if size/FPS acceptable); MediaPipe float16 vs full | Measure jitter on still hands, flexed/stiff fingers, occlusion |
| Pose (upper limb, seated) | MediaPipe Pose lite / full / heavy | RTMPose-s/m (ONNX Runtime Web WASM/WebGPU); MoveNet Thunder (TF.js) | Track-UL suggests MediaPipe is adequate for shoulder/elbow; check trunk landmarks for compensation |
| Face landmarks / asymmetry | MediaPipe Face Landmarker (468 pts + 52 blendshapes) | Landmark features + LR/XGBoost (StrokeCare), blendshape L/R deltas, mesh-image CNN (FP-codebase) | Subject-independent evaluation; personal baseline |
| Smoothing | EMA (Therapeutic-Hand-Rehab-Game) | One Euro filter; per-joint Kalman (MotionBridge) | Latency vs jitter trade-off |
| Rep counting | Hysteresis + dwell FSM (reach-and-rise, hand_ai) | Small temporal model on landmarks (1D-CNN/GRU), LSTM from Stroke_Rehab_System | Exercise videos (Complete/Incomplete) |
| Compensation / form | Rule thresholds (ReminiCare-style, rehabitation) | RF/GBDT on causal indicators (stroke-compensation-transfer-eval), ST-GCN (NRC-rehab RAST-G@) | TRSP, IntelliRehabDS, LOSO |
| **Personal model (M11)** | Generic thresholds | Per-patient k-NN / LR / small GBDT on k labelled reps; population + personal blend; abstention | BM-PERS-1; Frontiers Med 2025 motivates it |
| Dysarthria detection | eGeMAPS + LR | Frozen WavLM Base + head (dysarthria-main), HuBERT + LoRA (Dysarthic-Speech) | Speaker-independent TORGO split; EN only |
| ASR (EN) | Whisper small/base | wav2vec2-large-xls-r-300m dysarthria (asr-dysarthria, ONNX) | TORGO WER per severity |
| ASR (ID) | Whisper (multilingual) | Indonesian Whisper fine-tunes; MMS | Small team-recorded ID set |
| **Target-phrase scoring (BM-PHRASE-1)** | Free ASR + CER/WER | Known-text CTC/GOP scoring with `wav2vec2-xlsr-53-espeak` phonemes (GOP-SA style); Indonesian G2P | Detects slurred words instead of auto-correcting them |
| Acoustic features | WebAudio (RMS, pitch via autocorrelation) | openSMILE eGeMAPS / parselmouth (server) | Validate browser metrics against Praat |
| TTS (ID/EN) | Web Speech API voices | Piper / MMS-TTS (offline, consistent voice) | Check Indonesian voice availability per platform |
| Object detection (ADL) | MediaPipe Object Detector (EfficientDet-Lite) | YOLO-family ONNX in browser; Roboflow cup/spoon/bowl-trained model | Plastic cup, spoon, bowl |
