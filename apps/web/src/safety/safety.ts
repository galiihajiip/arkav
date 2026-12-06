/**
 * Session safety (Block 15, M9): the symptom check before and after movement practice, its rules, and today's state on
 * this device (so it works offline). Rules follow docs/08_SAFETY_PRIVACY_ETHICS.md "Red flags → stop and escalate":
 * chest pain / shortness of breath, new weakness / numbness / slurred speech / face droop, sudden dizziness or loss of
 * balance, a fall → stop the session and show the emergency path. Pain ≥ 7/10 → no practice today (rest + tell the
 * care team). High fatigue or moderate pain → a lighter session. See ADR-0019.
 */
import type { Advice } from "../tools/journal";

export type RedFlag = "chest_pain" | "new_weakness" | "dizziness" | "fall";
/** The API's red-flag vocabulary (SymptomCheckIn.red_flags). */
export type ApiRedFlag = RedFlag | "shortness_of_breath" | "sudden_headache" | "face_droop" | "speech_trouble" | "vision_loss" | "fainting";
export type CheckContext = "pre_session" | "post_session";

export interface SymptomAnswers {
  pain: number | null;      // 0–10 (faces scale)
  fatigue: number | null;   // 0, 3, 7, 10
  dizzy: boolean | null;
  chest: boolean | null;
  newWeakness: boolean | null;
  fall: boolean | null;     // after the session only
}
export const EMPTY_ANSWERS: SymptomAnswers = { pain: null, fatigue: null, dizzy: null, chest: null, newWeakness: null, fall: null };

export type Decision =
  | { kind: "stop"; flags: RedFlag[] }
  | { kind: "rest"; reason: "pain" | "fatigue" }
  | { kind: "lighter"; reason: "pain" | "fatigue" }
  | { kind: "ok" };

export const PAIN_STOP = 7;
export const PAIN_LIGHTER = 4;
export const FATIGUE_LIGHTER = 7;
export const FATIGUE_REST = 10;

/** The questions asked in each context, in order (one per screen). */
export const QUESTIONS: Record<CheckContext, (keyof SymptomAnswers)[]> = {
  pre_session: ["chest", "newWeakness", "dizzy", "pain", "fatigue"],
  post_session: ["chest", "newWeakness", "dizzy", "fall", "pain", "fatigue"],
};

export function redFlags(a: SymptomAnswers): RedFlag[] {
  const f: RedFlag[] = [];
  if (a.chest) f.push("chest_pain");
  if (a.newWeakness) f.push("new_weakness");
  if (a.dizzy) f.push("dizziness");
  if (a.fall) f.push("fall");
  return f;
}

/** Decide from the answers so far. A red flag stops everything at once (later questions are not needed). */
export function evaluate(a: SymptomAnswers): Decision {
  const flags = redFlags(a);
  if (flags.length) return { kind: "stop", flags };
  if (a.pain !== null && a.pain >= PAIN_STOP) return { kind: "rest", reason: "pain" };
  if (a.fatigue !== null && a.fatigue >= FATIGUE_REST) return { kind: "rest", reason: "fatigue" };
  if (a.pain !== null && a.pain >= PAIN_LIGHTER) return { kind: "lighter", reason: "pain" };
  if (a.fatigue !== null && a.fatigue >= FATIGUE_LIGHTER) return { kind: "lighter", reason: "fatigue" };
  return { kind: "ok" };
}

/** The server's symptom-check record (POST /sync symptom_checks). Red flags use the API's vocabulary. */
export function toSymptomRecord(a: SymptomAnswers, context: CheckContext, sessionId: string | null, at = new Date()) {
  return {
    id: crypto.randomUUID(), context, pain: a.pain, fatigue: a.fatigue,
    red_flags: redFlags(a).flatMap((f): ApiRedFlag[] => (f === "chest_pain" ? ["chest_pain", "shortness_of_breath"] : [f])),
    session_id: sessionId, recorded_at: at.toISOString(),
  };
}

// ---- Today's state on this device -------------------------------------------------------------------------------

/** A pre-session check counts for this long (one check before the morning, another later in the day). */
export const CHECK_VALID_MS = 4 * 60 * 60 * 1000;

export interface DayState {
  day: string;               // local date (toDateString)
  checkedAt: string | null;  // last pre-session check
  decision: Decision["kind"] | null;
  reason: "pain" | "fatigue" | null;
  pain: number | null;       // the latest pre-session pain answer (shown on the rest page)
  stopped: boolean;          // a red flag today: movement practice stays closed today
  override: boolean;         // "a health worker said I may practise today" (explicit, confirmed)
  practiceMs: number;        // camera-practice time today (session caps)
}
const KEY = (owner: string) => `regain.safety.${owner}`;
const today = (now = new Date()) => now.toDateString();
const fresh = (now = new Date()): DayState => ({ day: today(now), checkedAt: null, decision: null, reason: null, pain: null, stopped: false, override: false, practiceMs: 0 });

export function loadDay(owner: string, now = new Date()): DayState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY(owner)) ?? "null") as DayState | null;
    return s && s.day === today(now) ? { ...fresh(now), ...s } : fresh(now);
  } catch { return fresh(now); }
}
export function saveDay(owner: string, s: DayState) { localStorage.setItem(KEY(owner), JSON.stringify(s)); }
export function updateDay(owner: string, f: (s: DayState) => Partial<DayState>, now = new Date()): DayState {
  const s = loadDay(owner, now);
  const next = { ...s, ...f(s) };
  saveDay(owner, next);
  return next;
}

/** Record a finished check (pre or post) in today's state. */
export function recordDecision(owner: string, d: Decision, context: CheckContext, now = new Date()): DayState {
  return updateDay(owner, (s) => ({
    checkedAt: context === "pre_session" || d.kind !== "ok" ? now.toISOString() : s.checkedAt,
    decision: d.kind === "ok" && s.decision && context === "post_session" ? s.decision : d.kind,
    reason: d.kind === "rest" || d.kind === "lighter" ? d.reason : s.reason,
    stopped: s.stopped || d.kind === "stop",
  }), now);
}

export type GateState = "blocked" | "rest" | "check" | "open";
/** What the movement-practice gate shows now. */
export function gateState(s: DayState, now = new Date()): GateState {
  if (s.stopped && !s.override) return "blocked";
  if (s.decision === "rest" && !s.override && s.checkedAt && now.getTime() - Date.parse(s.checkedAt) < CHECK_VALID_MS) return "rest";
  if (!s.checkedAt || now.getTime() - Date.parse(s.checkedAt) >= CHECK_VALID_MS) return "check";
  return "open";
}

/** Today's advice from the symptom check, in the journal's Advice shape (so the exercise dose uses one rule). */
export function safetyAdvice(s: DayState): Advice {
  const light = s.decision === "lighter" || (s.decision === "rest" && s.override);
  return { light, repsFactor: light ? 0.6 : 1, talk: false, reason: light ? s.reason : null };
}
/** Merge journal and symptom-check advice: the lighter one wins, never heavier. */
export function mergeAdvice(a: Advice, b: Advice): Advice {
  if (!b.light) return a;
  if (!a.light) return b;
  return { ...a, repsFactor: Math.min(a.repsFactor, b.repsFactor) };
}

// ---- Session time caps and rest prompts --------------------------------------------------------------------------

/** Ask for a rest after this much camera practice in one go, and again at every further step. */
export const REST_EVERY_MS = 15 * 60 * 1000;
/** Daily total after which "finish for today" becomes the suggested choice. */
export const DAILY_SOFT_CAP_MS = 45 * 60 * 1000;
export const REST_BREAK_S = 120;

/** Add practice time to today's total; returns the new total. */
export function addPracticeMs(owner: string, ms: number, now = new Date()): number {
  return updateDay(owner, (s) => ({ practiceMs: s.practiceMs + Math.max(0, ms) }), now).practiceMs;
}
