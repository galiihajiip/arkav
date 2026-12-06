import { beforeEach, describe, expect, it } from "vitest";
import {
  addPracticeMs, CHECK_VALID_MS, EMPTY_ANSWERS, evaluate, gateState, loadDay, mergeAdvice, recordDecision, redFlags, safetyAdvice,
  toSymptomRecord, updateDay, type SymptomAnswers,
} from "../src/safety/safety";

const a = (x: Partial<SymptomAnswers>): SymptomAnswers => ({ ...EMPTY_ANSWERS, ...x });

describe("symptom-check rules (docs/08 red flags)", () => {
  it("any red flag stops the session", () => {
    expect(evaluate(a({ chest: true }))).toEqual({ kind: "stop", flags: ["chest_pain"] });
    expect(evaluate(a({ newWeakness: true, dizzy: true }))).toEqual({ kind: "stop", flags: ["new_weakness", "dizziness"] });
    expect(evaluate(a({ fall: true, pain: 0 })).kind).toBe("stop");
    // A red flag outranks everything else, even no pain.
    expect(evaluate(a({ chest: true, pain: 0, fatigue: 0 })).kind).toBe("stop");
  });
  it("pain ≥ 7 → rest; 4–6 → lighter; very tired → rest; tired → lighter", () => {
    expect(evaluate(a({ pain: 7 }))).toEqual({ kind: "rest", reason: "pain" });
    expect(evaluate(a({ pain: 10, fatigue: 0 }))).toEqual({ kind: "rest", reason: "pain" });
    expect(evaluate(a({ pain: 4 }))).toEqual({ kind: "lighter", reason: "pain" });
    expect(evaluate(a({ fatigue: 10 }))).toEqual({ kind: "rest", reason: "fatigue" });
    expect(evaluate(a({ fatigue: 7 }))).toEqual({ kind: "lighter", reason: "fatigue" });
    expect(evaluate(a({ pain: 2, fatigue: 3, chest: false, newWeakness: false, dizzy: false }))).toEqual({ kind: "ok" });
  });
  it("record uses the API vocabulary (chest → chest pain + shortness of breath)", () => {
    const r = toSymptomRecord(a({ chest: true, pain: 3 }), "pre_session", null);
    expect(r.red_flags).toEqual(["chest_pain", "shortness_of_breath"]);
    expect(r).toMatchObject({ context: "pre_session", pain: 3, session_id: null });
    expect(redFlags(a({ chest: false, fall: false }))).toEqual([]);
  });
});

describe("today's gate on this device", () => {
  beforeEach(() => localStorage.clear());
  const now = new Date("2026-12-06T08:00:00");
  it("asks first, opens after an ok check, asks again after 4 hours", () => {
    expect(gateState(loadDay("p", now), now)).toBe("check");
    recordDecision("p", { kind: "ok" }, "pre_session", now);
    expect(gateState(loadDay("p", now), now)).toBe("open");
    const later = new Date(now.getTime() + CHECK_VALID_MS + 1000);
    expect(gateState(loadDay("p", later), later)).toBe("check");
  });
  it("a red flag closes movement practice for the day, even after a later ok answer; override reopens", () => {
    recordDecision("p", { kind: "stop", flags: ["chest_pain"] }, "pre_session", now);
    recordDecision("p", { kind: "ok" }, "pre_session", now);
    expect(gateState(loadDay("p", now), now)).toBe("blocked");
    updateDay("p", () => ({ override: true }), now);
    expect(gateState(loadDay("p", now), now)).not.toBe("blocked");
    // The next day starts fresh.
    const tomorrow = new Date("2026-12-07T08:00:00");
    expect(gateState(loadDay("p", tomorrow), tomorrow)).toBe("check");
  });
  it("a red flag after practice also closes the day", () => {
    recordDecision("p", { kind: "ok" }, "pre_session", now);
    recordDecision("p", { kind: "stop", flags: ["fall"] }, "post_session", now);
    expect(gateState(loadDay("p", now), now)).toBe("blocked");
  });
  it("rest today; lighter advice merges with the journal (never heavier)", () => {
    recordDecision("p", { kind: "rest", reason: "pain" }, "pre_session", now);
    expect(gateState(loadDay("p", now), now)).toBe("rest");
    recordDecision("q", { kind: "lighter", reason: "fatigue" }, "pre_session", now);
    const adv = safetyAdvice(loadDay("q", now));
    expect(adv).toMatchObject({ light: true, repsFactor: 0.6, reason: "fatigue" });
    const none = { light: false, repsFactor: 1, talk: true, reason: null };
    expect(mergeAdvice(none, adv).light).toBe(true);
    expect(mergeAdvice(adv, none)).toEqual(adv);
  });
  it("owners are separate (patient vs guest on a shared phone)", () => {
    recordDecision("p", { kind: "stop", flags: ["fall"] }, "pre_session", now);
    expect(gateState(loadDay("guest", now), now)).toBe("check");
  });
  it("practice time adds up per day", () => {
    addPracticeMs("p", 60_000, now);
    expect(addPracticeMs("p", 30_000, now)).toBe(90_000);
  });
});
