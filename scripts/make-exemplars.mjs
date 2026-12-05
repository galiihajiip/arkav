// Optional "do it like this" videos for the exercise setup screen, cut from the public upper-limb exercise-video
// dataset (references/datasets, faces blurred by the dataset authors where visible). LOCAL USE ONLY: the dataset
// licence is not yet confirmed (docs/audit/LICENSES.md), so the output folder is git-ignored and not deployed publicly.
// Usage: node scripts/make-exemplars.mjs   (needs ffmpeg)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "references/datasets/upper-limb-exercise-videos/Exercise");
const OUT = join(ROOT, "apps/web/public/exemplars");
const MAP = { open_hand: "4_Opening the Hand", lift_wrist: "3_Lifting the Wrist", extend_elbow: "2_Extending the Elbow", lift_object: "1_Lifting an Object" };

if (!existsSync(SRC)) { console.error("dataset not found"); process.exit(1); }
mkdirSync(OUT, { recursive: true });
for (const [id, folder] of Object.entries(MAP)) {
  const dir = ["Test", "Train"].map((s) => join(SRC, folder, "Complete", s)).find(existsSync);
  const clip = dir && readdirSync(dir).filter((f) => f.endsWith(".mp4")).sort()[0];
  if (!clip) continue;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(dir, clip), "-an", "-vf", "scale=-2:360,fps=24", "-c:v", "libx264",
    "-profile:v", "baseline", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "28", join(OUT, `${id}.mp4`)]);
  console.log(`exemplars/${id}.mp4 <- ${folder}/${clip}`);
}
