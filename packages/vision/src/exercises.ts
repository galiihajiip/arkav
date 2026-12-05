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
  /** Catalog version this definition corresponds to (apps/api/app/catalog/exercises.json); defaults to 1. */
  version?: number;
  module: "hand" | "upper_limb" | "adl";
  /** Best camera view. "side": a front camera cannot see the forward (depth) part, so ROM is flagged as partial. */
  bestView?: "front" | "side";
  /** Standing exercise: only with a caregiver present (fall risk). */
  requiresCaregiver?: boolean;
  /** Posture (compensation) indicators are measured during this exercise (pose-based, upper body). */
  compensation?: boolean;
  /** Unit of the underlying signal for therapist numbers. */
  unit?: "deg" | "sw" | "ratio";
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
    // Finger abduction (hand_ai FINGER_SPREAD metric, palm-scaled).
    id: "finger_spread", version: 2, module: "hand",
    title: { id: "Merenggangkan jari", en: "Spreading the fingers" },
    instruction: { id: "Rapatkan jari-jari, lalu renggangkan selebar yang nyaman.", en: "Bring your fingers together, then spread them as wide as is comfortable." },
    signals: { close_up: "finger_spread", upper_body: "finger_spread" }, direction: 1, needsHand: true,
    poseLandmarks: HAND_ONLY, rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 300, gapMs: 1000 },
    defaultSets: { reps: 10, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Mulai dengan jari rapat.", en: "Start with your fingers together." },
      almost: { id: "Hampir! Renggangkan sedikit lagi.", en: "Almost! Spread a little more." },
      good: { id: "Bagus!", en: "Good!" },
      slow: { id: "Pelan-pelan saja.", en: "Nice and slow." },
    },
    safety: { id: "Berhenti jika terasa nyeri tajam.", en: "Stop if you feel sharp pain." },
  },
  {
    // Thumb to each fingertip in turn; the runner reports which finger was reached (per-finger feedback).
    id: "thumb_opposition", version: 2, module: "hand",
    title: { id: "Ibu jari ke ujung jari", en: "Thumb to each fingertip" },
    instruction: { id: "Sentuhkan ibu jari ke ujung telunjuk, lalu buka. Ulangi ke jari tengah, manis, dan kelingking.", en: "Touch your thumb to your index fingertip, then open. Repeat with the middle, ring and little finger." },
    signals: { close_up: "thumb_touch", upper_body: "thumb_touch" }, direction: 1, needsHand: true,
    poseLandmarks: HAND_ONLY, rep: { enter: 0.8, exit: 0.35, start: 0.25, dwellMs: 150, gapMs: 1000 },
    defaultSets: { reps: 8, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Mulai dari telunjuk.", en: "Start with the index finger." },
      almost: { id: "Hampir menyentuh! Sedikit lagi.", en: "Almost touching! A little more." },
      good: { id: "Tersentuh, bagus!", en: "Touched, well done!" },
      slow: { id: "Pelan-pelan, satu jari satu kali.", en: "Slowly, one finger at a time." },
    },
    safety: { id: "Berhenti jika terasa nyeri tajam.", en: "Stop if you feel sharp pain." },
  },
  {
    // Pinch & hold: the dwell is the hold time (3 s), so a rep only counts when the pinch is held.
    id: "pinch_hold", version: 2, module: "hand",
    title: { id: "Mencubit dan menahan", en: "Pinch and hold" },
    instruction: { id: "Cubit ibu jari dan telunjuk, tahan sampai hitungan tiga, lalu lepas.", en: "Pinch your thumb and index finger, hold for a count of three, then let go." },
    signals: { close_up: "pinch", upper_body: "pinch" }, direction: 1, needsHand: true,
    poseLandmarks: HAND_ONLY, rep: { enter: 0.8, exit: 0.35, start: 0.25, dwellMs: 3000, gapMs: 1000 },
    defaultSets: { reps: 6, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Cubit lalu tahan.", en: "Pinch and hold." },
      almost: { id: "Tahan sedikit lebih lama.", en: "Hold a little longer." },
      good: { id: "Kuat sekali, bagus!", en: "Strong, well done!" },
      slow: { id: "Lepas perlahan.", en: "Let go slowly." },
    },
    safety: { id: "Jangan menekan terlalu keras. Berhenti jika nyeri.", en: "Do not press too hard. Stop if it hurts." },
  },
  {
    // Finger tapping: speed and regularity of thumb–index taps (tapRhythm on rep times).
    id: "finger_tapping", version: 2, module: "hand",
    title: { id: "Mengetuk jari", en: "Finger tapping" },
    instruction: { id: "Ketukkan telunjuk ke ibu jari berulang-ulang, secepat yang nyaman.", en: "Tap your index finger to your thumb again and again, as fast as is comfortable." },
    signals: { close_up: "pinch", upper_body: "pinch" }, direction: 1, needsHand: true,
    poseLandmarks: HAND_ONLY, rep: { enter: 0.75, exit: 0.4, start: 0.3, dwellMs: 40, gapMs: 800 },
    defaultSets: { reps: 20, sets: 2, restSec: 30 },
    cues: {
      start: { id: "Ketuk, ketuk, ketuk.", en: "Tap, tap, tap." },
      almost: { id: "Sentuhkan sampai rapat.", en: "Touch all the way." },
      good: { id: "Ritmenya bagus!", en: "Nice rhythm!" },
      slow: { id: "Tidak perlu terburu-buru.", en: "No need to rush." },
    },
    safety: { id: "Berhenti jika tangan terasa kram.", en: "Stop if your hand cramps." },
  },
  {
    id: "extend_elbow", version: 2, module: "upper_limb", compensation: true,
    title: { id: "Meluruskan siku", en: "Extending the elbow" },
    instruction: { id: "Tekuk siku, lalu luruskan lengan ke depan sejauh yang nyaman.", en: "Bend your elbow, then straighten your arm forward as far as is comfortable." },
    signals: { upper_body: "elbow_angle", close_up: "hand_size" }, direction: 1, needsHand: false,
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
    id: "lift_object", module: "upper_limb", compensation: true,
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

const ARM_CUES = (lift: { id: string; en: string }) => ({
  start: { id: "Duduk tegak, punggung bersandar.", en: "Sit tall, back against the chair." },
  almost: { id: "Hampir! Sedikit lagi.", en: "Almost! A little more." },
  good: lift,
  slow: { id: "Turunkan perlahan.", en: "Lower it slowly." },
});
const UPPER_REP = { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 300, gapMs: 1200 };
const SEATED_SAFETY = { id: "Duduk saat berlatih. Berhenti jika nyeri atau pusing.", en: "Stay seated. Stop if you feel pain or dizziness." };

// Block 08/09: upper limb & posture (M2). Seated by default; compensation indicators recorded for the therapist.
EXERCISES.push(
  {
    id: "shoulder_abduction", version: 2, module: "upper_limb", bestView: "front", compensation: true, unit: "deg",
    title: { id: "Mengangkat lengan ke samping", en: "Raising the arm to the side" },
    instruction: { id: "Angkat lengan lurus ke samping setinggi bahu, lalu turunkan perlahan.", en: "Raise your straight arm out to the side to shoulder height, then lower it slowly." },
    signals: { upper_body: "arm_elevation" }, direction: 1, needsHand: false, poseLandmarks: ARM, rep: UPPER_REP,
    defaultSets: { reps: 8, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Bagus, setinggi bahu!", en: "Good, shoulder height!" }), safety: SEATED_SAFETY,
  },
  {
    id: "shoulder_flexion", version: 2, module: "upper_limb", bestView: "side", compensation: true, unit: "deg",
    title: { id: "Mengangkat lengan ke depan", en: "Raising the arm forward" },
    instruction: { id: "Angkat lengan lurus ke depan setinggi yang nyaman, lalu turunkan perlahan.", en: "Raise your straight arm forward as high as is comfortable, then lower it slowly." },
    signals: { upper_body: "arm_elevation" }, direction: 1, needsHand: false, poseLandmarks: ARM, rep: UPPER_REP,
    defaultSets: { reps: 8, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Tinggi sekali, bagus!", en: "Nice and high!" }), safety: SEATED_SAFETY,
  },
  {
    id: "flex_elbow", version: 1, module: "upper_limb", bestView: "front", compensation: true, unit: "deg",
    title: { id: "Menekuk siku", en: "Bending the elbow" },
    instruction: { id: "Lengan di samping badan. Tekuk siku, bawa tangan ke arah bahu, lalu luruskan.", en: "Arm by your side. Bend your elbow to bring your hand toward your shoulder, then straighten." },
    signals: { upper_body: "elbow_angle" }, direction: -1, needsHand: false, poseLandmarks: ARM, rep: UPPER_REP,
    defaultSets: { reps: 10, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Tekukan yang bagus!", en: "Good bend!" }), safety: SEATED_SAFETY,
  },
  {
    id: "reach_forward", version: 2, module: "upper_limb", bestView: "front", compensation: true, unit: "ratio",
    title: { id: "Meraih ke depan", en: "Reaching forward" },
    instruction: { id: "Raih ke depan seolah mengambil gelas, luruskan siku, lalu kembali. Punggung tetap bersandar.", en: "Reach forward as if for a cup, straightening your elbow, then come back. Keep your back against the chair." },
    // Toward a front camera the reaching hand looks bigger (hand_size), so depth is measured from the front.
    signals: { upper_body: "hand_size" }, direction: 1, needsHand: true, poseLandmarks: ARM, rep: UPPER_REP,
    defaultSets: { reps: 8, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Raihan yang bagus!", en: "Good reach!" }), safety: SEATED_SAFETY,
  },
  {
    id: "reach_side", version: 1, module: "upper_limb", bestView: "front", compensation: true, unit: "sw",
    title: { id: "Meraih ke samping", en: "Reaching to the side" },
    instruction: { id: "Raih ke samping sejauh yang nyaman tanpa memiringkan badan, lalu kembali.", en: "Reach out to the side as far as is comfortable without leaning, then come back." },
    signals: { upper_body: "reach_side" }, direction: 1, needsHand: false, poseLandmarks: ARM, rep: UPPER_REP,
    defaultSets: { reps: 8, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Jauh sekali, bagus!", en: "Far reach, well done!" }), safety: SEATED_SAFETY,
  },
  {
    id: "hand_to_mouth", version: 2, module: "upper_limb", bestView: "front", compensation: true, unit: "sw",
    title: { id: "Tangan ke mulut (seperti minum)", en: "Hand to mouth (like drinking)" },
    instruction: { id: "Bawa tangan ke mulut seolah minum dari gelas, lalu turunkan ke meja.", en: "Bring your hand to your mouth as if drinking from a cup, then lower it to the table." },
    signals: { upper_body: "hand_mouth" }, direction: 1, needsHand: false, poseLandmarks: { left: [9, 10, 11, 13, 15], right: [9, 10, 12, 14, 16] }, rep: UPPER_REP,
    defaultSets: { reps: 8, sets: 2, restSec: 45 }, cues: ARM_CUES({ id: "Sampai mulut, bagus!", en: "All the way, well done!" }), safety: SEATED_SAFETY,
  },
  {
    id: "sit_to_stand", version: 1, module: "adl", bestView: "side", requiresCaregiver: true, unit: "sw",
    title: { id: "Berdiri dari duduk", en: "Sit to stand" },
    instruction: { id: "Kaki rata di lantai. Condongkan badan sedikit, berdiri, lalu duduk kembali perlahan.", en: "Feet flat on the floor. Lean forward a little, stand up, then sit back down slowly." },
    signals: { upper_body: "hip_rise" }, direction: 1, needsHand: false, poseLandmarks: { left: [11, 12, 23, 24], right: [11, 12, 23, 24] },
    rep: { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 500, gapMs: 1500 }, defaultSets: { reps: 5, sets: 2, restSec: 60 },
    cues: {
      start: { id: "Pastikan pendamping ada di dekat Anda.", en: "Make sure your helper is next to you." },
      almost: { id: "Hampir berdiri tegak.", en: "Almost standing tall." },
      good: { id: "Berdiri tegak, bagus! Duduk perlahan.", en: "Standing tall, well done! Sit down slowly." },
      slow: { id: "Pelan-pelan saja.", en: "Take it slowly." },
    },
    safety: { id: "Hanya dengan pendamping di samping Anda. Gunakan kursi kokoh tanpa roda.", en: "Only with a helper beside you. Use a sturdy chair without wheels." },
  },
);

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
