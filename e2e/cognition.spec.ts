/**
 * Module M5 (cognition) end to end: a full mixed session in Indonesian (pattern memory, finding pictures, sequence
 * memory, daily-task order) played correctly, with levels adapting and numbers synced; Stroop in English; the largest
 * text size on a phone; and a simulated left-sided miss pattern that brings up the scanning anchor next time.
 * Rounds are seeded (?seed=) so the boards are the same on every run.
 */
import { expect, test, type Page } from "@playwright/test";
import { applyPrefs, collectErrors, expectNoSeriousA11y, horizontalOverflow, markOnboarded, registerViaApi, TEXT } from "./helpers";

const desktopOnly = (name: string) => name !== "desktop-chromium";

/** Play whatever board is on screen, correctly (or skipping the left-half targets when `missLeft`). */
async function playRound(page: Page, opts: { missLeft?: boolean } = {}) {
  const cog = page.getByTestId("cog");
  const game = await cog.getAttribute("data-game");
  if (game === "cog_pattern_memory") {
    const grid = page.getByTestId("pattern-grid");
    await expect(grid).toHaveAttribute("data-showing", "0", { timeout: 15_000 });
    for (const c of await grid.locator('[data-target="1"]').all()) await c.click();
  } else if (game === "cog_visual_search") {
    const grid = page.getByTestId("search-grid");
    const cols = await grid.evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length);
    const targets = await grid.locator('[data-target="1"]').all();
    let missed = false;
    for (const c of targets) {
      const cell = Number(await c.getAttribute("data-cell"));
      if (opts.missLeft && (cell % cols) < cols / 2) { missed = true; continue; } // targets are never in a centre column
      await c.click();
    }
    if (missed) await page.getByRole("button", { name: /tidak menemukan lagi|can't find any more/ }).click();
  } else if (game === "cog_sequence_memory") {
    const seen: string[] = [];
    while (!(await page.getByTestId("seq-choices").isVisible())) {
      const k = await page.getByTestId("seq-show").getAttribute("data-key").catch(() => null);
      if (k && seen[seen.length - 1] !== k) seen.push(k);
      await page.waitForTimeout(100);
    }
    for (const k of seen) { await page.getByTestId("seq-choices").locator(`[data-key="${k}"]`).click(); await page.waitForTimeout(500); }
  } else if (game === "cog_daily_sequence") {
    const cards = page.getByTestId("daily-cards");
    const steps = await cards.locator("[data-step]").evaluateAll((els) => els.map((e) => [Number(e.getAttribute("data-step")), e.getAttribute("data-key")!] as const));
    for (const [, key] of steps.filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])) await cards.locator(`[data-key="${key}"]`).click();
  } else if (game === "cog_stroop") {
    for (;;) {
      const word = page.getByTestId("stroop-word");
      if (!(await word.isVisible().catch(() => false))) break;
      const ink = await word.getAttribute("data-ink");
      await page.waitForTimeout(500); // tremor guard on fast answers
      await page.locator(`.cog-ink[data-ink="${ink}"]`).click();
      if (await page.getByTestId("cog-feedback").isVisible().catch(() => false)) break;
    }
  }
  await expect(page.getByTestId("cog-feedback")).toBeVisible({ timeout: 10_000 });
  return (await page.getByTestId("cog-feedback").getAttribute("data-pass")) === "1";
}

async function playAll(page: Page, opts: { missLeft?: boolean; axe?: boolean } = {}) {
  const passes: boolean[] = [];
  const checked = new Set<string>();
  const doneHeading = page.getByRole("heading", { name: /Latihan otak selesai|Brain practice finished/ });
  for (let i = 0; i < 40; i++) {
    if (await doneHeading.isVisible().catch(() => false)) break;
    const start = page.getByRole("button", { name: /^(Mulai|Start)$/ });
    if (await start.isVisible().catch(() => false)) { await page.waitForTimeout(600); await start.click(); }
    const game = (await page.getByTestId("cog").getAttribute("data-game"))!;
    if (opts.axe && !checked.has(game)) { checked.add(game); await page.waitForTimeout(300); await expectNoSeriousA11y(page, `board ${game}`); }
    passes.push(await playRound(page, opts));
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /^(Lanjut|Next)$/ }).click();
  }
  await expect(doneHeading).toBeVisible();
  return passes;
}

test("full brain-practice session in Indonesian: four games, levels adapt, numbers synced", async ({ page }, info) => {
  test.skip(desktopOnly(info.project.name), "long flow: desktop only");
  test.setTimeout(480_000); // 19 rounds; about 1.5 min alone, over 4 min when the whole suite runs in parallel
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Bu Otak");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/otak?seed=42");
  await expect(page.getByRole("heading", { name: "Latihan otak" })).toBeVisible();
  await page.getByRole("button", { name: "Mulai latihan otak" }).click();
  const passes = await playAll(page, { axe: true });
  expect(passes.length).toBe(6 + 4 + 6 + 3);
  expect(passes.every(Boolean)).toBe(true);
  await expect(page.getByText("Hasil tersimpan dan akan dikirim ke terapis.")).toBeVisible();

  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
  const attempts = (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts as {
    exercise_slug: string; exercise_version: number; framing: string | null; side: string; summary: Record<string, unknown>; reps: { features: Record<string, number> }[];
  }[];
  const by = Object.fromEntries(attempts.map((a) => [a.exercise_slug, a]));
  expect(Object.keys(by).sort()).toEqual(["cog_daily_sequence", "cog_pattern_memory", "cog_sequence_memory", "cog_visual_search"]);
  expect(by.cog_pattern_memory!.exercise_version).toBe(2);
  for (const a of attempts) { expect([a.framing, a.side]).toEqual([null, "none"]); expect(a.summary).toMatchObject({ input: "touch", lang: "id", level_start: 1 }); }
  // All correct → two passes per level step: 6 pattern rounds reach level 4.
  expect(by.cog_pattern_memory!.summary.level_end).toBe(4);
  expect(by.cog_pattern_memory!.reps.map((r) => r.features.level)).toEqual([1, 1, 2, 2, 3, 3]);
  for (const r of by.cog_visual_search!.reps) expect([r.features.left_misses, r.features.right_misses, r.features.misses]).toEqual([0, 0, 0]);
  expect(by.cog_visual_search!.summary).toMatchObject({ side_flag: "none" });
  expect(by.cog_daily_sequence!.reps.every((r) => r.features.errors === 0)).toBe(true);
  // The session page (therapist view) shows the games' own measures, translated, not the movement columns.
  await page.goto(`/#/sesi/${s.id}`);
  await expect(page.getByTestId("features-table").first()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Terlewat kiri" }).first()).toBeVisible();
  await expect(page.getByText(/Mencari gambar · kedua sisi/)).toBeVisible();
  expect(errors).toEqual([]);

  // Levels are remembered on the device: the next pattern game starts at level 4.
  await page.goto("/#/otak?seed=7&game=cog_pattern_memory");
  await expect(page.getByTestId("cog")).toHaveAttribute("data-level", "4");
});

test("Stroop in English: colour of the letters, not the word; interference recorded", async ({ page }, info) => {
  test.skip(desktopOnly(info.project.name), "desktop only");
  test.setTimeout(120_000);
  const { user } = await registerViaApi(page.request, "patient", "Mr Stroop");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/otak?seed=3");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: /Colours and words/ }).click();
  await expect(page.getByText(/Touch the COLOUR OF THE LETTERS/).first()).toBeVisible();
  const passes = await playAll(page);
  expect(passes).toEqual([true, true]);
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
  const a = (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts[0];
  expect(a.exercise_slug).toBe("cog_stroop");
  expect(a.reps[0].features.accuracy).toBe(1);
  expect(a.reps[0].features).toHaveProperty("rt_incongruent_ms");
});

test("largest text on a phone: boards fit the width and every target stays at least 56 px", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-webkit", "phone layout");
  await page.goto("/#/otak?seed=11");
  await applyPrefs(page, { textAuto: false, textScale: TEXT.largest }, "/#/otak?seed=11");
  await page.getByRole("button", { name: /Finding pictures/ }).click();
  await page.getByRole("button", { name: /^Start$/ }).click();
  const grid = page.getByTestId("search-grid");
  await expect(grid).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  const sizes = await grid.locator("button").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(56);
  await expectNoSeriousA11y(page, "search board, largest text, phone");
  await playRound(page);
  // The hardest board (8 × 5) turns on its side on a phone and keeps its targets large.
  await page.evaluate(() => localStorage.setItem("regain.cog.levels", JSON.stringify({ cog_visual_search: 5 })));
  await page.goto("/#/otak?seed=12&game=cog_visual_search");
  await page.reload();
  await page.getByRole("button", { name: /^Start$/ }).click();
  await expect(page.getByTestId("cog")).toHaveAttribute("data-level", "5");
  const big = await grid.locator("button").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  expect(big).toHaveLength(40);
  expect(Math.min(...big)).toBeGreaterThanOrEqual(56);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});

test("left-side misses: the session notes it and the next boards show a scanning anchor on the left", async ({ page }, info) => {
  test.skip(desktopOnly(info.project.name), "desktop only");
  test.setTimeout(120_000);
  await page.goto("/#/otak?seed=5");
  await page.getByRole("button", { name: /Mencari gambar/ }).click();
  const passes = await playAll(page, { missLeft: true });
  expect(passes.every((p) => !p)).toBe(true);
  await expect(page.getByText(/sisi kiri lebih sering terlewat/)).toBeVisible();
  await page.getByRole("button", { name: "Kembali ke menu" }).click();
  await page.getByRole("button", { name: /Mencari gambar/ }).click();
  await page.getByRole("button", { name: /^Mulai$/ }).click();
  await expect(page.locator(".cog-anchor.left")).toBeVisible();
});
