/**
 * Exercises are data, not code: a definition names the signal, framing, thresholds and localised cues, and the generic
 * ExerciseRunner executes it. Adding an exercise means adding an entry here (Block 08/09 extend this list).
 * Sources for exercise choice: the upper-limb stroke exercise video dataset (4 exercises) and common home programmes;
 * every programme must be confirmed by the patient's therapist.
 */
import type { RepConfig } from "./reps";
import type { Framing } from "./quality";
import type { SignalName } from "./signals";

export interface Localised { id: string; en: string }

export interface ExerciseDefinition {
  id: string;
  module: "hand" | "upper_limb";
  title: Localised;
  instruction: Localised;
  /** Signal per supported framing mode (ADR-0003). */
  signals: Partial<Record<Framing, SignalName>>;
  /** +1: the movement increases the signal (e.g. opening the hand); -1: decreases it. */
  direction: 1 | -1;
  needsHand: boolean;
  /** Pose landmark indices that must be visible in upper-body mode, per side. */
  poseLandmarks: { left: number[]; right: number[] };
  rep: RepConfig;
  defaultSets: { reps: number; sets: number; restSec: number };
  cues: { start: Localised; almost: Localised; good: Localised; slow: Localised };
  safety: Localised;
}

const ARM = { left: [11, 13, 15], right: [12, 14, 16] };
const HAND_ONLY = { left: [], right: [] };

export const EXERCISES: ExerciseDefinition[] = [
  {
    id: "open_hand", module: "hand",
    title: { id: "Membuka telapak tangan", en: "Opening the hand" },
    instruction: { id: "Kepalkan tangan pelan-pelan, lalu buka jari selebar yang nyaman.", en: "Make a gentle fist, then open your fingers as wide as is comfortable." },
    signals: { close_up: "hand_openness", upper_body: "hand_openness" }, direction: 1, needsHand: true,
    poseLandmarks: HAND_ONLY, rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 300, gapMs: 1000 },
    defaultSets: { reps: 10, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Mulai dari kepalan tangan.", en: "Start with a fist." },
      almost: { id: "Hampir! Coba buka sedikit lagi.", en: "Almost! Try opening a little more." },
      good: { id: "Bagus sekali!", en: "Well done!" },
      slow: { id: "Pelan-pelan saja.", en: "Nice and slow." },
    },
    safety: { id: "Berhenti jika terasa nyeri tajam.", en: "Stop if you feel sharp pain." },
  },
  {
    id: "lift_wrist", module: "hand",
    title: { id: "Mengangkat pergelangan tangan", en: "Lifting the wrist" },
    instruction: { id: "Letakkan lengan bawah di meja. Angkat punggung tangan ke atas, lalu turunkan.", en: "Rest your forearm on the table. Lift the back of your hand up, then lower it." },
    signals: { close_up: "wrist_extension", upper_body: "wrist_extension" }, direction: 1, needsHand: true,
    poseLandmarks: ARM, rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 300, gapMs: 1000 },
    defaultSets: { reps: 10, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Lengan bawah tetap di meja.", en: "Keep your forearm on the table." },
      almost: { id: "Hampir! Angkat sedikit lagi.", en: "Almost! Lift a little higher." },
      good: { id: "Bagus!", en: "Good!" },
      slow: { id: "Turunkan perlahan.", en: "Lower it slowly." },
    },
    safety: { id: "Jangan memaksa gerakan yang terasa sakit.", en: "Do not force a painful movement." },
  },
  {
    id: "extend_elbow", module: "upper_limb",
    title: { id: "Meluruskan siku", en: "Extending the elbow" },
    instruction: { id: "Tekuk siku, lalu luruskan lengan ke depan sejauh yang nyaman.", en: "Bend your elbow, then straighten your arm forward as far as is comfortable." },
    signals: { upper_body: "elbow_angle", close_up: "hand_height" }, direction: 1, needsHand: false,
    poseLandmarks: ARM, rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 250, gapMs: 1000 },
    defaultSets: { reps: 10, sets: 2, restSec: 45 },
    cues: {
      start: { id: "Duduk tegak, bahu rileks.", en: "Sit tall, shoulders relaxed." },
      almost: { id: "Hampir lurus! Sedikit lagi.", en: "Almost straight! A little more." },
      good: { id: "Lengan lurus, bagus!", en: "Arm straight, great!" },
      slow: { id: "Kembali pelan-pelan.", en: "Come back slowly." },
    },
    safety: { id: "Duduk saat berlatih. Berhenti jika pusing.", en: "Stay seated. Stop if you feel dizzy." },
  },
  {
    id: "lift_object", module: "upper_limb",
    title: { id: "Mengangkat benda ringan", en: "Lifting a light object" },
    instruction: { id: "Pegang botol plastik kosong, angkat setinggi dada, lalu letakkan kembali.", en: "Hold an empty plastic bottle, lift it to chest height, then put it back." },
    signals: { upper_body: "wrist_rise", close_up: "hand_height" }, direction: 1, needsHand: true,
    poseLandmarks: ARM, rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 250, gapMs: 1200 },
    defaultSets: { reps: 8, sets: 2, restSec: 45 },
    cues: {
      start: { id: "Genggam botolnya dengan mantap.", en: "Hold the bottle firmly." },
      almost: { id: "Hampir! Angkat sedikit lebih tinggi.", en: "Almost! Lift a little higher." },
      good: { id: "Bagus, letakkan perlahan.", en: "Good, put it down gently." },
      slow: { id: "Pelan saja, tidak perlu cepat.", en: "Take your time." },
    },
    safety: { id: "Gunakan benda kosong yang tidak pecah. Tetap duduk.", en: "Use an empty, unbreakable object. Stay seated." },
  },
];

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
