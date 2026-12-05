/**
 * M7 coach (Block 13) with the LLM off (the default): adaptive plan with plain-language reasons on Home, a rest day
 * after strong pain, the Ask screen (emergency → 119, education → source + safety line, medicines → clinician),
 * the weekly summary for a linked family member, and accessibility at the largest text in dark mode.
 */
import { expect, test } from "@playwright/test";
import { applyPrefs, clippedControls, expectNoSeriousA11y, horizontalOverflow, markOnboarded, registerViaApi } from "./helpers";

const H = { origin: "https://localhost" };

test("Home shows today's plan with reasons, a coach line, and a rest day after strong pain", async ({ page, browser }) => {
  const { user } = await registerViaApi(page.request, "patient", "Bu Pelatih");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/");
  const first = page.getByTestId("plan-item").first();
  await expect(first).toHaveAttribute("data-action", "start");
  await expect(first.getByTestId("plan-reason")).toContainText(/sedikit di bawah target terapis|a little below your therapist's target/);
  await expect(first.getByRole("link", { name: /^(Mulai|Start)$/ })).toHaveAttribute("href", /reps=8&sets=2/);
  await expect(page.getByTestId("coach-motivation")).not.toBeEmpty();

  // Another patient reports pain 8 today: their plan says rest, with the reason.
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const p2 = await ctx.newPage();
  const b = await registerViaApi(p2.request, "patient", "Pak Nyeri");
  await markOnboarded(p2.request, b.user.id);
  expect((await p2.request.post(`/api/v1/patients/${b.user.id}/sync`, { headers: H, data: { symptom_checks: [
    { id: crypto.randomUUID(), context: "daily", pain: 8, recorded_at: new Date().toISOString() }] } })).ok()).toBe(true);
  await p2.goto("/#/");
  await expect(p2.getByTestId("plan-item").first()).toHaveAttribute("data-action", "rest");
  await expect(p2.getByText(/Istirahat hari ini|Rest today/).first()).toBeVisible();
  await expect(p2.getByText(/nyeri 8 dari 10|pain is 8 out of 10/).first()).toBeVisible();
  await ctx.close();
});

test("Ask: emergency gets 119, an education answer cites the app, a medicine question goes to the clinician", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Pak Tanya");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/tanya");
  await expect(page.getByRole("link", { name: /Telepon 119|Call 119/ }).first()).toHaveAttribute("href", "tel:119");
  const input = page.getByTestId("ask-input");
  const send = page.getByRole("button", { name: /^(Tanyakan|Ask)$/ });
  await input.fill("Wajah ayah saya mencong sejak tadi");
  await send.click();
  await expect(page.getByTestId("ask-answer")).toHaveAttribute("data-route", "emergency");
  await expect(page.getByTestId("ask-answer")).toContainText("119");
  await input.fill("Saya sangat capek setelah latihan");
  await send.click();
  await expect(page.getByTestId("ask-answer")).toHaveAttribute("data-route", "template");
  await expect(page.getByRole("link", { name: /Rasa lelah setelah stroke|Tiredness after stroke/ })).toBeVisible();
  await expect(page.getByText(/Bila ada gejala mendadak|If anything starts suddenly/)).toBeVisible();
  await input.fill("Berapa dosis aspirin untuk saya?");
  await send.click();
  await expect(page.getByTestId("ask-answer")).toHaveAttribute("data-route", "clinician");
});

test("family member sees the weekly summary; coach screens pass axe at the largest text in dark mode", async ({ page, browser }) => {
  const { user } = await registerViaApi(page.request, "patient", "Bu Ringkas");
  await markOnboarded(page.request, user.id);
  const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "caregiver" } })).json();
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const cg = await ctx.newPage();
  await registerViaApi(cg.request, "caregiver", "Anak E2E");
  expect((await cg.request.post("/api/v1/links/accept", { headers: H, data: { code: inv.code } })).ok()).toBe(true);
  await cg.goto(`/#/pasien/${user.id}`);
  await expect(cg.getByTestId("weekly-summary")).toContainText(/sesi latihan|practice sessions/);
  await ctx.close();
  for (const r of ["/#/", "/#/tanya"]) {
    await applyPrefs(page, { theme: "dark", textAuto: false, textScale: 1.6 }, r);
    await page.goto(r);
    await expect(page.locator("main h1")).toBeVisible();
    await expectNoSeriousA11y(page, `coach ${r}`);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    expect(await clippedControls(page)).toEqual([]);
  }
});
