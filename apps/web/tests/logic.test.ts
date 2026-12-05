import "fake-indexeddb/auto";
import { EXERCISES } from "@regain/vision";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { href, parse } from "../src/app/router";
import { matchCommand } from "../src/audio/voice";
import { permissionFixKey } from "../src/camera/recovery";
import { clear, STORES } from "../src/offline/db";
import { enqueue, flush, pending } from "../src/offline/outbox";
import { DEFAULT_PREFS, effectiveHand, fromServer, loadPrefs, toServer } from "../src/prefs/prefs";
import { browser, platform } from "../src/pwa/pwa";
import { buildSyncBody } from "../src/screens/exerciseRecord";

const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  android: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
};

describe("platform and permission recovery instructions", () => {
  it("detects iPadOS that pretends to be a Mac", () => {
    expect(platform(UA.ipad, 5)).toBe("ios");
    expect(platform(UA.macSafari, 0)).toBe("desktop");
    expect(platform(UA.iphone, 5)).toBe("ios");
  });
  it.each([
    [UA.iphone, 5, "media.fix.ios"], [UA.android, 5, "media.fix.android"], [UA.samsung, 5, "media.fix.samsung"],
    [UA.edge, 0, "media.fix.edge"], [UA.firefox, 0, "media.fix.firefox"], [UA.macSafari, 0, "media.fix.safari_mac"],
  ])("%#: picks the right steps", (ua, touch, key) => {
    expect(permissionFixKey(ua as string, touch as number)).toBe(key);
  });
  it("names browsers", () => {
    expect(browser(UA.samsung)).toBe("samsung");
    expect(browser(UA.edge)).toBe("edge");
  });
});

describe("voice commands", () => {
  it.each([
    ["Berhenti", "id", "stop"], ["oke sekarang mulai", "id", "start"], ["tolong ulangi", "id", "help"],
    ["ulangi lagi dong", "id", "repeat"], ["lanjut", "id", "next"], ["please stop now", "en", "stop"],
    ["say that again", "en", "repeat"], ["ayo berhenti dulu", "id", "stop"], ["selamat pagi", "id", null],
  ])("“%s” (%s) → %s", (text, lang, cmd) => {
    expect(matchCommand(text, lang as "id" | "en")).toBe(cmd);
  });
});

describe("preferences", () => {
  beforeEach(() => localStorage.clear());
  it("puts controls toward the unaffected hand", () => {
    expect(effectiveHand("auto", "right")).toBe("left");
    expect(effectiveHand("auto", "left")).toBe("right");
    expect(effectiveHand("auto", null)).toBe("right");
    expect(effectiveHand("left", "left")).toBe("left");
  });
  it("migrates the Block 04 storage keys", () => {
    localStorage.setItem("regain.lang", "en");
    localStorage.setItem("regain.scale", "1.4");
    localStorage.setItem("regain.voice", "off");
    expect(loadPrefs()).toMatchObject({ lang: "en", textScale: 1.4, textAuto: false, voice: false });
  });
  it("round-trips through the server format without the device-specific camera", () => {
    const p = { ...DEFAULT_PREFS, theme: "contrast" as const, cameraId: "cam-1" };
    const server = toServer(p);
    expect(server).not.toHaveProperty("cameraId");
    expect(fromServer(server, { ...DEFAULT_PREFS, cameraId: "cam-2" })).toEqual({ ...p, cameraId: "cam-2" });
  });
});

describe("router", () => {
  it("parses routes with params and query", () => {
    expect(parse("#/pasien/abc-1")).toMatchObject({ name: "patient", params: { id: "abc-1" } });
    expect(parse("#/latihan?ex=open_hand&autocal=1").query.get("ex")).toBe("open_hand");
    expect(parse("").name).toBe("home");
    expect(parse("#/nope").name).toBe("notFound");
    expect(href("exercise", {}, { ex: "lift_wrist" })).toBe("#/latihan?ex=lift_wrist");
  });
});

describe("exercise → sync payload", () => {
  const def = EXERCISES.find((e) => e.id === "open_hand")!;
  const base = {
    sessionId: "00000000-0000-4000-8000-000000000001", calibrationId: "00000000-0000-4000-8000-000000000002", def,
    side: "right" as const, framing: "close_up" as const, startedAt: new Date("2026-12-05T08:00:00Z"),
    endedAt: new Date("2026-12-05T08:02:00Z"), device: { delegate: "CPU" as const, fps: 15, inferMs: 50 },
  };
  it("counts outcomes, clamps scores and times, orders the calibration range", () => {
    const body = buildSyncBody({ ...base, calibration: { rest: 0.7, target: 0.2 }, quality: { no_hand: 12, too_fast: 3 }, reps: [
      { idx: 0, outcome: "rep", startMs: 100.4, endMs: 1900, peak: 1.02, score: 1.3 },
      { idx: 1, outcome: "partial", startMs: 2500, endMs: 3600, peak: 0.6, score: null },
      { idx: 2, outcome: "aborted", startMs: 4000, endMs: 3990, peak: null, score: null },
    ] });
    const a = body.sessions![0]!.attempts![0]!;
    expect([a.reps_completed, a.reps_partial, a.reps_aborted]).toEqual([1, 1, 1]);
    expect(a.reps![0]).toMatchObject({ started_ms: 100, personal_score: 1, quality_flags: ["no_hand"] });
    expect(a.reps![2]!.ended_ms).toBeGreaterThanOrEqual(a.reps![2]!.started_ms);
    expect(body.calibrations![0]!.values).toMatchObject({ lo: 0.2, hi: 0.7, rest: 0.7, target: 0.2 });
    expect(a.calibration_id).toBe(base.calibrationId);
  });
  it("omits a degenerate calibration instead of sending an invalid one", () => {
    const body = buildSyncBody({ ...base, calibration: { rest: 0.5, target: 0.5 }, quality: {}, reps: [] });
    expect(body.calibrations).toEqual([]);
    expect(body.sessions![0]!.attempts![0]!.calibration_id).toBeNull();
  });
});

describe("offline outbox", () => {
  beforeEach(async () => { await clear(STORES.outbox); });
  const ok = () => new Response(JSON.stringify({ results: [], server_time: "", alerts_created: 0 }), { status: 200 });
  const err = (status: number, code: string) => new Response(JSON.stringify({ error: { code } }), { status });

  it("delivers in order and empties the queue", async () => {
    await enqueue("p1", { symptom_checks: [] }, "a");
    await enqueue("p1", { symptom_checks: [] }, "b");
    const f = vi.fn(async () => ok());
    expect(await flush(f as unknown as typeof fetch)).toEqual({ sent: 2, left: 0, error: null });
    expect(await pending()).toEqual([]);
  });
  it("keeps everything when offline and stops at the first retryable failure", async () => {
    await enqueue("p1", {}, "a"); await enqueue("p1", {}, "b");
    const f = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    const r = await flush(f as unknown as typeof fetch);
    expect(r).toMatchObject({ sent: 0, left: 2, error: "network_error" });
    expect(f).toHaveBeenCalledTimes(1);
    expect((await pending()).map((i) => i.attempts).sort()).toEqual([0, 1]);
  });
  it("keeps items refused for missing consent (retry after the patient allows it)", async () => {
    await enqueue("p1", {}, "a");
    const r = await flush((async () => err(403, "consent_required")) as unknown as typeof fetch);
    expect(r).toMatchObject({ left: 1, error: "consent_required" });
  });
  it("sets aside permanently invalid items so they do not block the queue", async () => {
    await enqueue("p1", {}, "bad"); await enqueue("p1", {}, "good");
    let n = 0;
    const r = await flush((async () => (n++ === 0 ? err(422, "validation_error") : ok())) as unknown as typeof fetch);
    expect(r.sent).toBe(1);
    expect(await pending()).toEqual([]);
  });
});
