/**
 * Module M3 (face) end to end. The fake webcam shows a hand, not a face, so the tests replay recorded face-landmark
 * numbers (packages/vision/test/fixtures/face_parity.json: MediaPipe output for dataset photos, no images) through the
 * test hook `window.__REGAIN_FACE_REPLAY__`. The rest is real: camera start, worker, quality guard,
 * guided expressions, baseline comparison, escalation, sync, and the exercise engine.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";

type Case = { image: string; aspect: number; points: number[][]; blend: Record<string, number>; expected: Record<string, number> };
const FX = JSON.parse(readFileSync(join(__dirname, "..", "packages/vision/test/fixtures/face_parity.json"), "utf8")) as { cases: Case[] };
const USUAL = FX.cases.find((c) => c.image === "NonStroke/img_0022.jpg")!; // even mouth (mouth_v 0.017)
const CHANGED = FX.cases.find((c) => c.image === "Stroke/img_0028.jpg")!; // one mouth corner much lower (mouth_v 0.25)

/** Dataset photos are cropped tightly to the face: shrink toward the centre, like a webcam frame with margins. */
const obs = (c: Case, blend: Record<string, number> = c.blend) => ({
  points: c.points.map((p) => [0.5 + (p[0]! - 0.5) * 0.6, 0.5 + (p[1]! - 0.5) * 0.6]),
  blend, count: 1, aspect: c.aspect,
});

async function replay(page: Page, frames: unknown[]) {
  await page.addInitScript((f) => { (window as unknown as { __REGAIN_FACE_REPLAY__: unknown }).__REGAIN_FACE_REPLAY__ = f; }, frames);
}

async function runCheck(page: Page) {
  await page.getByRole("button", { name: /Mulai cek wajah|Start face check/ }).click();
  await expect(page.getByTestId("hud")).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await expect(page.getByTestId("face-check")).toBeVisible();
  // Six expressions (each waits for its cue or a short timeout, then records a steady window).
  await expect(page.getByRole("heading", { name: /Hasil cek wajah|Face check result/ })).toBeVisible({ timeout: 150_000 });
}

test("face check: first check records a starting point; a repeat in English is similar; never says normal", async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Pak Wajah E2E");
  await markOnboarded(page.request, user.id);
  await replay(page, [obs(USUAL)]);
  await page.goto("/#/wajah");
  await runCheck(page);
  await expect(page.getByText(/Data awal wajah Anda sudah tersimpan/)).toBeVisible();
  await expect(page.getByText(/Ini bukan diagnosis/)).toBeVisible();
  const baseline = await page.evaluate(() => JSON.parse(localStorage.getItem("regain.face.baseline") ?? "{}"));
  expect(Object.keys(baseline).sort()).toEqual(["brows", "cheeks", "eyes", "neutral", "pucker", "smile"]);

  await page.getByRole("button", { name: /^(Kembali|Back)$/ }).click();
  await page.getByRole("button", { name: "English" }).click();
  await runCheck(page);
  await expect(page.getByText("Your face looks similar to your earlier checks.")).toBeVisible();
  await expect(page.getByText("Compared with 1 earlier check.")).toBeVisible();
  await expect(page.getByText(/This is not a diagnosis/)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/\bnormal\b/i);

  // Synced as assessments (numbers only), no alert for a similar face.
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/assessments`)).json()).length,
    { timeout: 30_000 }).toBe(2);
  const alerts = await (await page.request.get(`/api/v1/patients/${user.id}/alerts`)).json();
  expect(alerts.filter((a: { kind: string }) => a.kind === "face_change")).toEqual([]);
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});

test("face check: a face much different from the personal baseline escalates to 119 and BE-FAST", async ({ page }) => {
  test.setTimeout(240_000);
  const { user } = await registerViaApi(page.request, "patient", "Bu Darurat E2E");
  await markOnboarded(page.request, user.id);
  // Five earlier checks of the usual face (tiny jitter, as real repeats would have).
  const capture = (i: number) => Object.fromEntries(Object.entries(USUAL.expected).filter(([k]) => k !== "yaw")
    .map(([k, v]) => [k, v + ((i % 3) - 1) * 0.004]));
  const seeded = Object.fromEntries(["neutral", "brows", "eyes", "smile", "cheeks", "pucker"].map((e) => [e, [0, 1, 2, 3, 4].map(capture)]));
  await page.addInitScript((b) => { if (!localStorage.getItem("regain.face.baseline")) localStorage.setItem("regain.face.baseline", b); }, JSON.stringify(seeded));
  await replay(page, [obs(CHANGED)]);
  await page.goto("/#/wajah");
  await runCheck(page);
  await expect(page.getByText("Wajah Anda tampak sangat berbeda dari biasanya.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Telepon 119|Call 119/ }).first()).toHaveAttribute("href", "tel:119");
  await expect(page.getByText(/Tinggi sudut mulut kiri dan kanan/)).toBeVisible();
  // The changed face never becomes the new baseline.
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("regain.face.baseline") ?? "{}"));
  expect(after.neutral).toHaveLength(5);
  // The care team gets an urgent alert.
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/alerts`)).json())
    .filter((a: { kind: string }) => a.kind === "face_change").length, { timeout: 30_000 }).toBe(1);
  await page.getByRole("link", { name: /Buka panduan BE-FAST/ }).click();
  await expect(page).toHaveURL(/#\/darurat/);
});

test("face exercise: smile with a weaker right side counts reps and records symmetry", async ({ page }) => {
  test.setTimeout(240_000);
  const { user } = await registerViaApi(page.request, "patient", "Bu Senyum E2E");
  await markOnboarded(page.request, user.id);
  // One smile cycle: rest, rise, hold, fall. The right side reaches 70% of the left.
  const frames = [];
  for (let i = 0; i < 90; i++) {
    const ph = i % 90;
    const s = ph < 35 ? 0.02 : ph < 45 ? 0.02 + (ph - 35) * 0.075 : ph < 80 ? 0.77 : 0.77 - (ph - 80) * 0.075;
    frames.push(obs(USUAL, { ...USUAL.blend, mouthSmileLeft: s, mouthSmileRight: s * 0.7 }));
  }
  await replay(page, frames);
  await page.goto("/#/wajah?mode=exercise&move=face_smile");
  await expect(page.getByRole("radio", { name: /^Tersenyum/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: /^Kanan/ }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await expect(page.getByTestId("hud")).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 120_000 })
    .toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByRole("heading", { name: /Latihan selesai|Exercise finished/ })).toBeVisible();
  await expect(page.getByText("Kesamaan kiri–kanan")).toBeVisible();

  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
  const a = (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts[0];
  expect([a.exercise_slug, a.exercise_version, a.framing, a.side]).toEqual(["face_smile", 2, "face", "right"]);
  const sym = a.reps.filter((r: { outcome: string }) => r.outcome === "rep").map((r: { features: { symmetry: number } }) => r.features.symmetry);
  expect(sym.length).toBeGreaterThanOrEqual(2);
  for (const v of sym) expect(v).toBeCloseTo(0.7, 1);
});
