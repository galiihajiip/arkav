/**
 * M8 progress views with real data (history synced through the API): charts have text summaries and a table view,
 * the calendar labels every day, achievements show, and everything passes axe at the largest text in dark and
 * high-contrast themes, for the patient and a caregiver.
 */
import { expect, test } from "@playwright/test";
import { applyPrefs, clippedControls, expectNoSeriousA11y, horizontalOverflow, markOnboarded, registerViaApi } from "./helpers";

const H = { origin: "https://localhost" };

function session(daysAgo: number, slug: string, reps: number) {
  const start = new Date(Date.now() - daysAgo * 864e5 - 3600e3).toISOString();
  const end = new Date(Date.now() - daysAgo * 864e5 - 3000e3).toISOString();
  return { id: crypto.randomUUID(), started_at: start, ended_at: end, client_updated_at: end, device: {}, model_versions: {},
    attempts: [{ id: crypto.randomUUID(), exercise_slug: slug, exercise_version: 2, side: "right", framing: null, started_at: start, ended_at: end,
      reps_completed: reps, reps_partial: 1, reps_aborted: 0, summary: { rom_mean: 0.5 + 0.02 * (20 - daysAgo) }, reps: [] }] };
}

test("progress with history: charts, table view, calendar, achievements; caregiver trends; accessible", async ({ page, browser }) => {
  const { user } = await registerViaApi(page.request, "patient", "Pak Grafik");
  await markOnboarded(page.request, user.id);
  const sessions = [20, 19, 18, 5, 2, 1, 0].map((d, i) => session(d, i % 2 ? "lift_wrist" : "open_hand", 8 + i))
    .concat([session(3, "cog_stroop", 12)]);
  expect((await page.request.post(`/api/v1/patients/${user.id}/sync`, { headers: H, data: { sessions } })).ok()).toBe(true);
  await page.goto("/#/progres");
  await expect(page.getByTestId("weeks-chart")).toContainText(/Minggu ini|This week/);
  await page.getByTestId("weeks-chart").getByRole("button", { name: /tabel|table/ }).click();
  await expect(page.getByTestId("weeks-chart").getByRole("table")).toBeVisible();
  await expect(page.getByTestId("calendar").locator("li")).toHaveCount(35);
  await expect(page.getByTestId("calendar").locator("li").last()).toHaveAttribute("aria-label", /berlatih|practised/);
  await expect(page.getByTestId("achievements").locator('[data-earned="true"]')).not.toHaveCount(0);
  for (const theme of ["dark", "contrast"]) {
    await applyPrefs(page, { theme, textAuto: false, textScale: 1.6 }, "/#/progres");
    await page.goto("/#/progres");
    await expect(page.getByTestId("compare-chart")).toBeVisible();
    await expectNoSeriousA11y(page, `progress ${theme}`);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    expect(await clippedControls(page)).toEqual([]);
  }
  const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "caregiver" } })).json();
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "en-US" });
  const cg = await ctx.newPage();
  await registerViaApi(cg.request, "caregiver", "Daughter E2E");
  expect((await cg.request.post("/api/v1/links/accept", { headers: H, data: { code: inv.code } })).ok()).toBe(true);
  await applyPrefs(cg, { theme: "dark", textAuto: false, textScale: 1.6, lang: "en" }, `/#/pasien/${user.id}`);
  await cg.goto(`/#/pasien/${user.id}`);
  await expect(cg.getByTestId("trend-cards")).toContainText(/Hand/);
  await expect(cg.getByTestId("module-chart")).toBeVisible();
  await expect(cg.getByTestId("compare-table")).toBeVisible();
  await expectNoSeriousA11y(cg, "caregiver patient page");
  expect(await horizontalOverflow(cg)).toBeLessThanOrEqual(1);
  await ctx.close();
});
