// Copies the MediaPipe WASM runtime from node_modules and downloads the official models (SHA-256 verified) into
// public/ so the PWA serves everything from its own origin (works offline, no third-party CDN at runtime).
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "public");
const require = createRequire(import.meta.url);
const wasmDir = join(dirname(require.resolve("@mediapipe/tasks-vision")), "wasm");

mkdirSync(join(pub, "mediapipe"), { recursive: true });
// The vision worker is an ES-module worker and loads the module variant only (FilesetResolver useModule = true).
for (const f of ["vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"]) {
  copyFileSync(join(wasmDir, f), join(pub, "mediapipe", f));
}

const BASE = "https://storage.googleapis.com/mediapipe-models";
// Checksums of the models benchmarked in Block 03 (ml/models/SHA256SUMS). Update both together.
const MODELS = {
  "hand_landmarker.task": ["hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task", "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"],
  "pose_landmarker_lite.task": ["pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task", "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"],
  "pose_landmarker_full.task": ["pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task", "4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad"],
  "face_landmarker.task": ["face_landmarker/face_landmarker/float16/latest/face_landmarker.task", "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"],
  // Block 12B ADL tasks: object detector chosen by BM-OBJ-1 (ml/bench/bm_obj1.py, ADR-0016).
  "efficientdet_lite2_int8.tflite": ["object_detector/efficientdet_lite2/int8/latest/efficientdet_lite2.tflite", "b3f50554cb0ea559e90328845f7d9ba4d13c8bff372914d24e06bc8bb72fa896"],
};
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
mkdirSync(join(pub, "models"), { recursive: true });
for (const [name, [path, want]] of Object.entries(MODELS)) {
  const dest = join(pub, "models", name);
  if (existsSync(dest) && (!want || sha(readFileSync(dest)) === want)) continue;
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`download failed ${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (want && sha(buf) !== want) throw new Error(`checksum mismatch for ${name}`);
  writeFileSync(dest, buf);
  console.log(`downloaded ${name} (${(buf.length / 1048576).toFixed(1)} MB)`);
}

// Block 11: ONNX Runtime Web (WASM) for on-device speech recognition, from node_modules (no CDN at runtime).
// transformers.js pins its own onnxruntime-web build; copy that one (resolved through packages/speech → transformers).
const reqSpeech = createRequire(join(here, "..", "..", "..", "packages", "speech", "package.json"));
const reqTf = createRequire(reqSpeech.resolve("@huggingface/transformers"));
let ortDir = dirname(reqTf.resolve("onnxruntime-web"));
while (!existsSync(join(ortDir, "package.json"))) ortDir = dirname(ortDir);
ortDir = join(ortDir, "dist");
mkdirSync(join(pub, "ort"), { recursive: true });
for (const f of ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"]) {
  if (existsSync(join(ortDir, f))) copyFileSync(join(ortDir, f), join(pub, "ort", f));
}

// Whisper (OpenAI, MIT) as ONNX q8 from onnx-community, pinned to a commit and SHA-256 verified. The app uses
// ASR_MODEL in src/speech/useSpeech.ts (chosen by BM-ASR-1, ADR-0014); REGAIN_WHISPER=whisper-base fetches the other.
const WHISPER = {
  "whisper-tiny": ["ff4177021cc41f7db950912b73ea4fdf7d01d8e7", {
    "config.json": "46aeea0a406afbeb563fc8e59ca10609203df4299af6a83f73752fef369efd2d",
    "generation_config.json": "f5c67e5a4f7102f8cb4d058bc95da276bbc19eeec997267c3bb0f25ef68facd1",
    "preprocessor_config.json": "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
    "tokenizer.json": "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566",
    "tokenizer_config.json": "2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce",
    "onnx/encoder_model_quantized.onnx": "2af4a414ca47aa30f61246017e5fe82b0a8d229281d1255ba666a2a7f6b84d19",
    "onnx/decoder_model_merged_quantized.onnx": "25e807a962b6349356d0ea5d0dfe530b7e5bf0e2a484aeca0359d03143faddd3",
  }],
  "whisper-base": ["27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c", {
    "config.json": "f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b",
    "generation_config.json": "61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0",
    "preprocessor_config.json": "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
    "tokenizer.json": "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566",
    "tokenizer_config.json": "2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573",
    "onnx/encoder_model_quantized.onnx": "5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46",
    "onnx/decoder_model_merged_quantized.onnx": "fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b",
  }],
};
const which = process.env.REGAIN_WHISPER ?? readFileSync(join(here, "..", "src", "speech", "useSpeech.ts"), "utf8").match(/ASR_MODEL = "([\w-]+)"/)[1];
const [rev, files] = WHISPER[which];
for (const [file, want] of Object.entries(files)) {
  const dest = join(pub, "models", which, file);
  if (existsSync(dest) && sha(readFileSync(dest)) === want) continue;
  mkdirSync(dirname(dest), { recursive: true });
  const res = await fetch(`https://huggingface.co/onnx-community/${which}/resolve/${rev}/${file}`);
  if (!res.ok) throw new Error(`download failed ${which}/${file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== want) throw new Error(`checksum mismatch for ${which}/${file}`);
  writeFileSync(dest, buf);
  console.log(`downloaded ${which}/${file} (${(buf.length / 1048576).toFixed(1)} MB)`);
}
console.log("assets ready");
