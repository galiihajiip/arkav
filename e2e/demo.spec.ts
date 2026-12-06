/**
 * Demo mode (Block 17): runs only against a stack started with `make demo` (skips otherwise). The presenter path signs
 * in to the synthetic accounts, the sample camera drives a real exercise, and every step of the story opens.
 */
import { expect, test } from "@playwright/test";
import { L, passSymptomCheck, repCount, settle } from "./flows";
import { collectErrors, passFraming } from "./helpers";

test.beforeEach(async ({ request, browserName }) => {
  test.skip(browserName !== "chromium", "presenter laptop runs Chrome; WebKit logs media-control noise for the sample clip");
  const on = (await (await request.get("/api/v1/demo")).json()).enabled;
  test.skip(!on, "stack not in demo mode (make demo)");
});

test("presenter path: every step opens the right account and screen; the sample camera counts reps", async ({ page, context }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await context.grantPermissions([]); // the sample camera needs no camera permission
  await page.goto("/#/demo");
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(page.getByTestId("demo-steps").locator("li")).toHaveCount(7);

  // 1. Patient home: a plan across modules with reasons.
  await page.getByTestId("demo-open-home").click();
  await expect(page.getByRole("heading", { name: /Halo, Demo Pak Budi/ })).toBeVisible();
  await expect(page.getByTestId("plan-item")).toHaveCount(7);

  // 2. Exercise with the sample camera (no webcam involved).
  await page.goto("/#/demo");
  await page.getByRole("switch", { name: /Pakai kamera contoh/ }).click();
  await page.getByTestId("demo-open-exercise").click();
  await passSymptomCheck(page);
  await settle(page);
  await page.getByRole("button", { name: L("Mulai", "Start", true) }).click();
  await expect(page.getByTestId("demo-camera-badge")).toBeVisible();
  await passFraming(page);
  await expect.poll(() => repCount(page), { timeout: 120_000 }).toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: L("Berhenti", "Stop", true) }).click();
  await expect(page.getByRole("heading", { name: /Latihan selesai/ })).toBeVisible();

  // 4–6. Family, therapist triage (Bu Wati first: high pain), therapist's patient page.
  await page.goto("/#/demo");
  await page.getByTestId("demo-open-family").click();
  await expect(page).toHaveURL(/#\/pasien\//);
  await expect(page.getByRole("heading", { name: /Demo Pak Budi/ })).toBeVisible();
  await page.goto("/#/demo");
  await page.getByTestId("demo-open-triage").click();
  const first = page.getByRole("listitem").filter({ has: page.getByTestId("triage") }).first();
  await expect(first).toContainText("Demo Bu Wati");
  await expect(first.getByTestId("triage")).toHaveAttribute("data-level", "red");
  await page.goto("/#/demo");
  await page.getByTestId("demo-open-personal").click();
  await expect(page.getByText(/Model pribadi/).first()).toBeVisible();
  // 7. Emergency with the operator card filled from the demo profile.
  await page.goto("/#/demo");
  await page.getByTestId("demo-open-emergency").click();
  await expect(page.getByTestId("sos-call-family")).toContainText("Sari");
  await expect(page.getByTestId("sos-operator")).toContainText("Jl. Contoh");
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});
