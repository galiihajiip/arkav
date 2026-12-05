import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ITEMS } from "./speech-items";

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

/**
 * Seated avatar seen from the front (VR-AOT dataset, CC BY 4.0): "reaching high" done with the avatar's RIGHT arm,
 * flipped horizontally so it reads as a LEFT-arm movement, then looped. Used by the mirror-therapy and
 * action-observation E2E tests (compared with the separate left-arm exemplar, never with itself).
 */
export const FAKE_AVATAR_CAMERA = join(__dirname, ".cache", "avatar_reach_high.y4m");
function avatarCamera() {
  if (existsSync(FAKE_AVATAR_CAMERA)) return;
  const src = join(__dirname, "..", "apps", "web", "public", "aot", "aot_reach_high_right.mp4");
  if (!existsSync(src)) { console.warn("avatar exemplar not built; mirror/AOT camera E2E tests will be skipped"); return; }
  mkdirSync(join(__dirname, ".cache"), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-stream_loop", "3", "-i", src, "-vf", "hflip,scale=640:480,fps=15,setsar=1", "-pix_fmt", "yuv420p", FAKE_AVATAR_CAMERA]);
}

/**
 * ADL tasks (Block 12B): the VR-AOT "Move Can" avatar clip (CC BY 4.0; e2e/fixtures, 640×360) as filmed: a seated
 * avatar moves a can onto a box and back with its RIGHT arm (a camera facing it, like a webcam). Looped 4 times. A
 * stand-in until the team records a consented cup-to-mouth clip (labelled as simulation).
 */
export const FAKE_ADL_CAMERA = join(__dirname, ".cache", "adl_move_can.y4m");
function adlCamera() {
  if (existsSync(FAKE_ADL_CAMERA)) return;
  const src = join(__dirname, "fixtures", "vraot_move_can_right.mp4");
  if (!existsSync(src)) { console.warn("ADL fixture clip missing; ADL camera E2E will be skipped"); return; }
  mkdirSync(join(__dirname, ".cache"), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-stream_loop", "3", "-i", src, "-vf", "fps=15,setsar=1", "-pix_fmt", "yuv420p", FAKE_ADL_CAMERA]);
}

/** Fake microphone: the synthetic sustained vowel from the speech fixtures (Praat KlattGrid, no person). */
export const FAKE_MIC = join(__dirname, "..", "packages", "speech", "test", "fixtures", "vowel_male.wav");
/** Spoken practice items in Indonesian and English (macOS voices; generated locally, never committed). */
export const SPEECH_AUDIO = join(__dirname, ".cache", "speech");
const VOICES = { id: "Damayanti", en: "Samantha" } as const;

function speechAudio() {
  const done = join(SPEECH_AUDIO, "done.json");
  if (existsSync(done)) return;
  try { execFileSync("which", ["say"]); } catch { console.warn("no macOS `say`: speech E2E tests will be skipped"); return; }
  mkdirSync(SPEECH_AUDIO, { recursive: true });
  // Content keys mirror packages/speech/src/content.ts (the spec checks every key it uses exists).
  for (const it of ITEMS) {
    const aiff = join(SPEECH_AUDIO, `${it.lang}_${it.key.replace(":", "__")}.aiff`), wav = join(SPEECH_AUDIO, `${it.lang}_${it.key.replace(":", "__")}.wav`);
    execFileSync("say", ["-v", VOICES[it.lang], "-r", String(it.rate), "-o", aiff, it.text]);
    // 2 s of silence after the speech, so the recorder's end-pointing stops on its own as with a person.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", aiff, "-af", "apad=pad_dur=2", "-ar", "16000", "-ac", "1", wav]);
    rmSync(aiff);
  }
  writeFileSync(done, JSON.stringify({ n: ITEMS.length }));
}

export default function globalSetup() {
  speechAudio();
  armCamera();
  avatarCamera();
  adlCamera();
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
