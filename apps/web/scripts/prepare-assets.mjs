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
console.log("assets ready");
