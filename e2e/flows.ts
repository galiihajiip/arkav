/**
 * Shared user flows for the golden journeys (Block 16). Every step goes through the real UI; labels match both
 * languages so the same flow runs in Indonesian and English.
 */
import { chromium, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { passFraming } from "./helpers";

export const H = { origin: "https://localhost" };
/** Bilingual label: Indonesian | English. */
export const L = (id: string, en: string, exact = false) => new RegExp(exact ? `^(${id}|${en})$` : `${id}|${en}`);
/** The tremor guard ignores a second tap within 450 ms; people take longer than that to read the next screen. */
export const settle = (page: Page) => page.waitForTimeout(550);

export interface Variant { name: string; lang: "id" | "en"; theme: "light" | "dark"; textScale: number }
export const VARIANTS: Variant[] = [
  { name: "ID, light, smallest text", lang: "id", theme: "light", textScale: 0.9 },
  { name: "EN, dark, largest text", lang: "en", theme: "dark", textScale: 1.6 },
];
/** Apply language, theme and text size before the app boots in every page of this context. */
export async function useVariant(ctx: BrowserContext, v: Variant) {
  await ctx.addInitScript((p) => {
    if (sessionStorage.getItem("variant-set")) return;
    sessionStorage.setItem("variant-set", "1");
    const cur = JSON.parse(localStorage.getItem("regain.prefs") ?? "{}");
    localStorage.setItem("regain.prefs", JSON.stringify({ ...cur, lang: p.lang, theme: p.theme, textAuto: false, textScale: p.textScale }));
  }, v);
}

/** Another "device" with a different fake camera (and microphone), signed in as the same person (cookies + storage). */
export async function deviceWith(page: Page, opts: { camera?: string; mic?: string }, v: Variant): Promise<{ browser: Browser; page: Page }> {
  const args = ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"];
  if (opts.camera) args.push(`--use-file-for-fake-video-capture=${opts.camera}`);
  if (opts.mic) args.push(`--use-file-for-fake-audio-capture=${opts.mic}`);
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: v.lang === "id" ? "id-ID" : "en-US", storageState: await page.context().storageState() });
  await useVariant(ctx, v);
  return { browser, page: await ctx.newPage() };
}

/** The symptom check before movement practice, all answers "no", pain 0, fresh. */
export async function passSymptomCheck(page: Page) {
  await expect(page.getByRole("heading", { name: L("Sebelum latihan", "Before you practise", true) })).toBeVisible({ timeout: 20_000 });
  for (const q of ["chest", "newWeakness", "dizzy"]) {
    await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", q);
    await settle(page);
    await page.getByTestId("sc-no").click();
  }
  await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "pain");
  await settle(page);
  await page.getByRole("radio", { name: L("Angka nyeri 0 dari 10", "Pain 0 out of 10") }).click();
  await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "fatigue");
  await settle(page);
  await page.getByRole("radio", { name: L("Segar", "Fresh", true) }).click();
}

export const repCount = async (page: Page) => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0);

/** Camera exercise from its setup page: start → framing → at least `reps` repetitions → stop → result page. */
export async function runCameraExercise(page: Page, reps = 1) {
  await settle(page);
  await page.getByRole("button", { name: L("Mulai", "Start", true) }).click();
  await expect(page.getByTestId("hud")).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await passFraming(page);
  await expect.poll(() => repCount(page), { timeout: 120_000 }).toBeGreaterThanOrEqual(reps);
  await page.getByRole("button", { name: L("Berhenti", "Stop", true) }).click();
  await expect(page.getByRole("heading", { name: L("Latihan selesai", "Exercise finished") })).toBeVisible();
}

/** The check on the result page: no pain, nothing new. */
export async function postCheckFine(page: Page) {
  await page.getByRole("radio", { name: L("Angka nyeri 0 dari 10", "Pain 0 out of 10") }).click();
  await settle(page);
  await page.getByRole("radio", { name: L("Tidak ada", "Nothing new", true) }).click();
  await expect(page.getByText(L("Jawaban Anda tersimpan", "Your answers are saved"))).toBeVisible();
}

/** Plan item on Home whose name matches; returns its Start link's href (the dose travels in the URL). */
export async function planHref(page: Page, name: RegExp): Promise<string> {
  const item = page.getByTestId("plan-item").filter({ hasText: name });
  await expect(item).toBeVisible({ timeout: 20_000 });
  const link = item.getByRole("link");
  return (await link.getAttribute("href"))!;
}

/** One brain-practice game (or a session) solved through the UI until the finish page. */
export async function playBrainPractice(page: Page) {
  const done = page.getByRole("heading", { name: L("Latihan otak selesai", "Brain practice finished") });
  for (let i = 0; i < 40; i++) {
    if (await done.isVisible().catch(() => false)) break;
    const start = page.getByRole("button", { name: L("Mulai", "Start", true) });
    const board = page.getByTestId("search-grid").or(page.getByTestId("pattern-grid"));
    await expect(start.or(board).or(done).first()).toBeVisible({ timeout: 15_000 });
    if (await done.isVisible().catch(() => false)) break;
    if (await start.isVisible().catch(() => false)) { await settle(page); await start.click(); }
    await expect(board).toBeVisible({ timeout: 15_000 });
    const game = (await page.getByTestId("cog").getAttribute("data-game"))!;
    if (game === "cog_visual_search") {
      for (const c of await page.getByTestId("search-grid").locator('[data-target="1"]').all()) await c.click();
    } else if (game === "cog_pattern_memory") {
      const grid = page.getByTestId("pattern-grid");
      await expect(grid).toHaveAttribute("data-showing", "0", { timeout: 15_000 });
      for (const c of await grid.locator('[data-target="1"]').all()) await c.click();
    } else throw new Error(`unsupported game in the golden journey: ${game}`);
    await expect(page.getByTestId("cog-feedback")).toBeVisible({ timeout: 10_000 });
    await settle(page);
    await page.getByRole("button", { name: L("Lanjut", "Next", true) }).click();
  }
  await expect(done).toBeVisible();
}

/** Face-landmark replay (no face in the fake camera): one smile cycle with a weaker right side. */
export function smileFrames(): unknown[] {
  type Case = { image: string; aspect: number; points: number[][]; blend: Record<string, number> };
  const fx = JSON.parse(readFileSync(join(__dirname, "..", "packages/vision/test/fixtures/face_parity.json"), "utf8")) as { cases: Case[] };
  const c = fx.cases.find((x) => x.image === "NonStroke/img_0022.jpg")!;
  const frames = [];
  for (let i = 0; i < 90; i++) {
    const s = i < 35 ? 0.02 : i < 45 ? 0.02 + (i - 35) * 0.075 : i < 80 ? 0.77 : 0.77 - (i - 80) * 0.075;
    frames.push({ points: c.points.map((p) => [0.5 + (p[0]! - 0.5) * 0.6, 0.5 + (p[1]! - 0.5) * 0.6]), blend: { ...c.blend, mouthSmileLeft: s, mouthSmileRight: s * 0.7 }, count: 1, aspect: c.aspect });
  }
  return frames;
}

/** Sessions on the server for a patient (as the signed-in user of `page`). */
export async function sessions(page: Page, patientId: string): Promise<{ id: string; exercises: string[] }[]> {
  return (await (await page.request.get(`/api/v1/patients/${patientId}/sessions`)).json()).items;
}
