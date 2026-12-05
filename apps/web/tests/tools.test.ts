/** M13 helpers: AAC board, reminders, weak-hand log, journal advice, EMG processing and game. */
import { beforeEach, describe, expect, it } from "vitest";
import { addTile, boardTiles, DEFAULT_TILES, EMPTY_CONFIG, matchSpoken, removeTile, restoreDefaults } from "../src/tools/aac";
import { missed, upcoming, validTime, type Reminder } from "../src/tools/reminders";
import { logTask, loadDay, saveDay, weakHandScore, type DayLog } from "../src/tools/weakHand";
import { adviceFor, lighter, type JournalEntry } from "../src/tools/journal";
import { Activation, BalloonGame, Envelope } from "../src/emg/emg";
import { MUSED_SIM } from "../src/emg/musedSim";

beforeEach(() => localStorage.clear());

describe("communication board", () => {
  it("adds, hides and restores tiles; custom tiles speak their own words", () => {
    let c = addTile(EMPTY_CONFIG, "🍌", "  Saya mau pisang  ", "c1");
    c = removeTile(c, "cold");
    expect(boardTiles(c).map((t) => t.id)).toContain("c1");
    expect(boardTiles(c).map((t) => t.id)).not.toContain("cold");
    expect(boardTiles(c).find((t) => t.id === "c1")!.text.id).toBe("Saya mau pisang");
    expect(boardTiles(removeTile(c, "c1")).some((t) => t.id === "c1")).toBe(false);
    expect(boardTiles(restoreDefaults(c)).length).toBe(DEFAULT_TILES.length + 1);
    expect(addTile(EMPTY_CONFIG, "🙂", "   ")).toEqual(EMPTY_CONFIG);
  });
  it("matches a spoken keyword to a tile in either language", () => {
    const tiles = boardTiles(EMPTY_CONFIG);
    expect(matchSpoken("haus", tiles, "id")?.id).toBe("thirsty");
    expect(matchSpoken("saya mau ke toilet", tiles, "id")?.id).toBe("toilet");
    expect(matchSpoken("call my family please", tiles, "en")?.id).toBe("family");
    expect(matchSpoken("saya", tiles, "id")).toBeNull();
  });
  it("urgent tiles include pain, toilet, family and breathlessness", () => {
    expect(DEFAULT_TILES.filter((t) => t.urgent).map((t) => t.id).sort()).toEqual(["breathless", "family", "pain", "toilet"]);
  });
});

describe("reminders", () => {
  const rs: Reminder[] = [{ id: "a", kind: "weak_hand", times: ["10:00", "15:00", "bad"] }, { id: "b", kind: "swallow", times: ["12:30"] }];
  it("upcoming and missed today", () => {
    const now = new Date(2026, 11, 6, 13, 0);
    expect(upcoming(rs, now).map((x) => x.r.id)).toEqual(["a"]);
    expect(missed(rs, new Date(2026, 11, 6, 11, 0), now).map((x) => x.r.kind)).toEqual(["swallow"]);
    expect(missed(rs, null, now).length).toBe(2);
    expect(missed(rs, new Date(2026, 11, 5, 23, 0), now).length).toBe(2); // yesterday's visit: count from midnight
    expect(validTime("24:00")).toBe(false);
  });
});

describe("weak-hand log", () => {
  it("scores the weak hand fully, both hands half, and keeps the chosen tasks for the next day", () => {
    let d: DayLog = { date: "2026-12-06", chosen: ["cup", "comb", "door", "wipe"], done: [] };
    d = logTask(d, "cup", "weak", "ok");
    d = logTask(d, "comb", "both", "hard");
    d = logTask(d, "door", "strong", "easy");
    expect(weakHandScore(d)).toBe(0.38);
    d = logTask(d, "door", "weak", "hard"); // changed answer replaces the old one
    expect(weakHandScore(d)).toBe(0.63);
    saveDay("u1", { ...d, chosen: ["cup", "switch"] });
    expect(loadDay("u1", "2026-12-07").chosen).toEqual(["cup", "switch"]);
  });
});

describe("journal advice", () => {
  const now = new Date(2026, 11, 6, 9, 0);
  const e = (o: Partial<JournalEntry>): JournalEntry => ({ id: "x", at: new Date(2026, 11, 6, 8, 0).toISOString(), mood: 2, fatigue: 3, pain: 0, ...o });
  it("a tiring or painful day makes the session lighter; a low mood suggests talking; yesterday does not count", () => {
    expect(adviceFor([e({ fatigue: 7 })], now)).toMatchObject({ light: true, reason: "fatigue" });
    expect(adviceFor([e({ pain: 7 })], now)).toMatchObject({ light: true, reason: "pain" });
    expect(adviceFor([e({ mood: 1 })], now)).toMatchObject({ light: false, talk: true });
    expect(adviceFor([e({ fatigue: 10, at: new Date(2026, 11, 5, 20, 0).toISOString() })], now).light).toBe(false);
    expect(lighter(10, adviceFor([e({ fatigue: 10 })], now))).toBe(6);
    expect(lighter(4, adviceFor([e({ fatigue: 10 })], now))).toBe(3);
    expect(lighter(10, adviceFor([], now))).toBe(10);
  });
});

describe("EMG", () => {
  it("envelope rises with activity and falls at rest; activation is relative to the person's own range", () => {
    const env = new Envelope(200);
    let quiet = 0, busy = 0;
    for (let i = 0; i < 400; i++) quiet = env.push(Math.sin(i) * 2);
    for (let i = 0; i < 400; i++) busy = env.push(Math.sin(i * 1.7) * 40);
    expect(busy).toBeGreaterThan(quiet * 5);
    const a = new Activation();
    for (let i = 0; i < 20; i++) { a.addRest(5 + (i % 3)); a.addMax(50 + (i % 5)); }
    expect(a.finish()).toBe(true);
    expect(a.value(6)).toBeLessThan(0.05);
    expect(a.value(60)).toBe(1);
  });
  it("the simulator data drives the balloon to stars", () => {
    expect(MUSED_SIM.envelope.length).toBeGreaterThan(1000);
    const a = new Activation();
    for (const v of MUSED_SIM.envelope.slice(0, 80)) a.addRest(v);
    for (const v of MUSED_SIM.envelope.slice(500, 600)) a.addMax(v);
    a.finish();
    const g = new BalloonGame();
    let s = { stars: 0 };
    MUSED_SIM.envelope.forEach((v, i) => { s = g.push(a.value(v), i * 50); });
    expect(s.stars).toBeGreaterThanOrEqual(1);
  });
});

describe("EMG simulator calibrated on the whole recording", () => {
  it("earns stars within the recording", () => {
    const a = new Activation();
    const s = [...MUSED_SIM.envelope].sort((x, y) => x - y);
    a.lo = s[Math.floor(0.2 * s.length)]!; a.hi = s[Math.floor(0.9 * s.length)]!;
    const g = new BalloonGame();
    let stars = 0;
    MUSED_SIM.envelope.forEach((v, i) => { stars = g.push(a.value(v), i * 50).stars; });
    expect(stars).toBeGreaterThanOrEqual(2);
  });
});

import { eventForRep, IdleWatch, LinePicker, VARIANTS } from "../src/coach/voiceCoach";
describe("voice coach", () => {
  it("milestones: halfway, two left, last; praise otherwise", () => {
    const evs = Array.from({ length: 10 }, (_, i) => eventForRep(i + 1, 10));
    expect(evs).toEqual(["good", "good", "good", "good", "halfway", "good", "good", "two_left", "last", "good"]);
    expect(eventForRep(3, 4)).toBe("last");
  });
  it("never repeats the same variant twice in a row; keys exist for every variant", async () => {
    const p = new LinePicker(7);
    let prev = "";
    for (let i = 0; i < 50; i++) { const k = p.next("good"); expect(k).not.toBe(prev); prev = k; }
    const { dictionaries } = await import("@regain/i18n");
    const { id, en } = dictionaries;
    for (const [ev, n] of Object.entries(VARIANTS)) for (let i = 0; i < n; i++) {
      expect((id as Record<string, string>)[`vc.${ev}.${i}`], `id vc.${ev}.${i}`).toBeTruthy();
      expect((en as Record<string, string>)[`vc.${ev}.${i}`], `en vc.${ev}.${i}`).toBeTruthy();
    }
  });
  it("idle prompt after 20 s without activity, at most every 30 s", () => {
    const w = new IdleWatch();
    expect(w.check(0)).toBe(false);
    expect(w.check(19_000)).toBe(false);
    expect(w.check(20_500)).toBe(true);
    expect(w.check(30_000)).toBe(false);
    w.activity(31_000);
    expect(w.check(45_000)).toBe(false);
    expect(w.check(52_000)).toBe(true);
  });
});
