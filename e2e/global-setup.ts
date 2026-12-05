import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Builds a fake-webcam file for Chromium (`--use-file-for-fake-video-capture`) from the public exercise-video dataset:
 * two complete "opening the hand" repetitions of the same volunteer, 360x640 @ 15 fps (y4m is uncompressed, so it is
 * generated on demand into a git-ignored cache rather than committed).
 */
export const FAKE_CAMERA = join(__dirname, ".cache", "open_hand.y4m");
/** Seated upper-body view (dataset "extending the elbow", subject 08, faces blurred by the dataset): pose E2E tests. */
export const FAKE_ARM_CAMERA = join(__dirname, ".cache", "extend_elbow.y4m");

function concat(clips: string[], out: string, scale: string) {
  mkdirSync(join(__dirname, ".cache"), { recursive: true });
  const inputs = clips.flatMap((c) => ["-i", c]);
  const filter = `${clips.map((_, i) => `[${i}:v]scale=${scale},fps=15,setsar=1[v${i}]`).join(";")};${clips.map((_, i) => `[v${i}]`).join("")}concat=n=${clips.length}:v=1:a=0[out]`;
  execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-map", "[out]", "-pix_fmt", "yuv420p", out]);
}

function armCamera() {
  if (existsSync(FAKE_ARM_CAMERA)) return;
  const dir = join(__dirname, "..", "references", "datasets", "upper-limb-exercise-videos", "Exercise", "2_Extending the Elbow", "Complete", "Test");
  const clips = ["08_02_01_01.mp4", "08_02_01_02.mp4", "08_02_01_03.mp4"].map((f) => join(dir, f)).filter(existsSync);
  if (clips.length) concat(clips, FAKE_ARM_CAMERA, "640:360");
}

export default function globalSetup() {
  armCamera();
  if (existsSync(FAKE_CAMERA)) return;
  const dir = join(__dirname, "..", "references", "datasets", "upper-limb-exercise-videos", "Exercise", "4_Opening the Hand", "Complete", "Train");
  if (!existsSync(dir)) { console.warn("exercise dataset not found; camera E2E tests will be skipped"); return; }
  const files = readdirSync(dir).filter((f) => f.endsWith(".mp4")).sort();
  const subject = files[0]?.slice(0, 2);
  const clips = files.filter((f) => f.startsWith(`${subject}_`)).slice(0, 2).map((f) => join(dir, f));
  if (clips.length === 0) { console.warn("no opening-the-hand clips found"); return; }
  mkdirSync(join(__dirname, ".cache"), { recursive: true });
  const inputs = clips.flatMap((c) => ["-i", c]);
  const filter = `${clips.map((_, i) => `[${i}:v]scale=360:640,fps=15,setsar=1[v${i}]`).join(";")};${clips.map((_, i) => `[v${i}]`).join("")}concat=n=${clips.length}:v=1:a=0[out]`;
  execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-map", "[out]", "-pix_fmt", "yuv420p", FAKE_CAMERA]);
}
