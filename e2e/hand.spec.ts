/**
 * Module M1 end to end with the fake camera (dataset "opening the hand" video): healthy-hand reference → calibration →
 * exercise with per-finger feedback → summary → Bloom game → everything synced; then the therapist reviews the session
 * (per-rep table, landmark replay, labels) and prescribes a programme.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, passFraming, PASSWORD, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");

test("patient: reference → exercise → summary → game → synced; therapist: review, replay, label, prescribe", async ({ page, browser }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Pak Hand E2E");
  await markOnboarded(page.request, user.id);

  // Exercise with a healthy-hand reference first.
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /Rekam tangan sehat|Record the healthy hand/ }).click();
  await expect(page.getByText(/Rekaman 1 dari 3|Take 1 of 3/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Rekaman 3 dari 3|Take 3 of 3/)).toBeVisible({ timeout: 30_000 });
  await passFraming(page);
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 90_000 })
    .toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("img", { name: /Seberapa jauh tiap jari terbuka|How far each finger opens/ })).toBeVisible();
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();

  // Summary in words + hand picture, then the game.
  await expect(page.getByRole("heading", { name: /Hasil latihan|Results/ })).toBeVisible();
  await expect(page.getByText(/dibanding tangan sehat|of your healthy hand/)).toBeVisible();
  await expect(page.getByText(/gerakan lengkap|complete movements/).first()).toBeVisible();
  await page.getByRole("link", { name: /Main game tangan|Play a hand game/ }).click();
  await expect(page.getByRole("radio", { name: /Bunga Mekar|Blooming Flower/ })).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Mulai bermain|Start playing/ }).click();
  const bloom = page.getByTestId("game-bloom");
  await expect.poll(async () => Number(await bloom.getAttribute("data-bloomed")), { timeout: 90_000 }).toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: /Selesai bermain|Finish/ }).click();
  await expect(page.getByRole("heading", { name: /Permainan selesai|Game finished/ })).toBeVisible();

  // Synced: the exercise (with per-rep metrics and a landmark trace), the game, and the healthy-hand reference.
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(2);
  const sessions = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items as { id: string; exercises: string[] }[];
  const ex = sessions.find((s) => s.exercises.includes("open_hand"))!;
  expect(sessions.some((s) => s.exercises.includes("game_bloom"))).toBe(true);
  const detail = await (await page.request.get(`/api/v1/sessions/${ex.id}`)).json();
  const attempt = detail.attempts[0];
  expect(attempt.has_trace).toBe(true);
  const rep = attempt.reps.find((r: { outcome: string }) => r.outcome === "rep");
  expect(rep.features).toHaveProperty("rom");
  expect(rep.features).toHaveProperty("match");
  expect(attempt.summary).toHaveProperty("match_mean");
  const cals = await (await page.request.get(`/api/v1/patients/${user.id}/calibrations`)).json();
  expect(cals.map((c: { kind: string }) => c.kind).sort()).toEqual(["healthy_ref", "range"]);
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);

  // Therapist side: link with an invite code, review, replay, label, prescribe.
  const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: { origin: "https://localhost" }, data: { relation: "therapist" } })).json();
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const tp = await ctx.newPage();
  const th = await registerViaApi(tp.request, "therapist", "Terapis E2E");
  // Verified therapist (admin step) via the demo admin account.
  const admin = await ctx.request.post("/api/v1/auth/login", { headers: { origin: "https://localhost" }, data: { login: "admin@demo.example.com", password: "regain-demo-2026", transport: "bearer" } });
  test.skip(!admin.ok(), "demo admin missing (run make seed-demo)");
  const token = (await admin.json()).token;
  expect((await ctx.request.post(`/api/v1/admin/users/${th.user.id}/verify`, { headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);
  expect((await tp.request.post("/api/v1/links/accept", { headers: { origin: "https://localhost" }, data: { code: inv.code } })).ok()).toBe(true);
  await tp.goto(`/#/sesi/${ex.id}`);
  await expect(tp.getByRole("heading", { name: /Detail latihan|Session detail/ })).toBeVisible();
  await expect(tp.getByRole("img", { name: /Rekaman gerakan tangan|Hand movement replay/ })).toBeVisible();
  await tp.getByRole("button", { name: /^(Putar|Play)$/ }).click();
  await expect(tp.getByRole("button", { name: /^(Jeda|Pause)$/ })).toBeVisible();
  await tp.getByRole("combobox", { name: /Label gerakan 1|Label for movement 1/ }).selectOption("complete");
  await expect.poll(async () => {
    const d = await (await tp.request.get(`/api/v1/sessions/${ex.id}`)).json();
    return d.attempts[0].reps[0].label;
  }).toBe("complete");
  await tp.goto(`/#/pasien/${user.id}`);
  await tp.getByRole("combobox", { name: /Tambah latihan|Add an exercise/ }).selectOption("pinch_hold");
  await tp.getByRole("button", { name: /Simpan sebagai versi baru|Save as a new version/ }).click();
  await expect(tp.getByText(/Tersimpan sebagai versi 1|Saved as version 1/)).toBeVisible();
  const prog = await (await page.request.get(`/api/v1/patients/${user.id}/programme`)).json();
  expect(prog.items.map((i: { exercise_slug: string }) => i.exercise_slug)).toEqual(["pinch_hold"]);
  expect(prog.items[0].exercise_version).toBe(2);
  await ctx.close();
});

test("games screen passes axe and works at the largest text size", async ({ page }) => {
  const { expectNoSeriousA11y, applyPrefs, clippedControls } = await import("./helpers");
  await applyPrefs(page, { textAuto: false, textScale: 1.6, theme: "dark" }, "/#/permainan");
  await expect(page.getByRole("heading", { name: /Permainan tangan|Hand games/ })).toBeVisible();
  await expectNoSeriousA11y(page, "games");
  expect(await clippedControls(page)).toEqual([]);
});
