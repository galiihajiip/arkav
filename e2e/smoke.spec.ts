import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("API health and readiness through the HTTPS proxy", async ({ request }) => {
  expect((await request.get("/health")).ok()).toBeTruthy();
  const ready = await (await request.get("/ready")).json();
  expect(ready).toEqual({ status: "ok", database: "ok", redis: "ok" });
});

test("hello flow: PWA → API → Postgres → UI", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "REGAIN" })).toBeVisible();
  const button = page.getByRole("button", { name: /Cek koneksi|Check connection/ });
  await button.click();
  await expect(page.getByRole("status")).toHaveText(/(Tersambung|Connected).*\d+/);
  expect(errors).toEqual([]);
  if (test.info().project.name.includes("chromium")) {
    // The PWA service worker must register (offline support).
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBeGreaterThan(0);
  }
});

test("language auto-detects and switches in one tap", async ({ page }, info) => {
  await page.goto("/");
  const expected = info.project.use.locale?.startsWith("id") ? "id" : "en";
  await expect(page.locator("html")).toHaveAttribute("lang", expected);
  await page.getByRole("button", { name: expected === "id" ? "English" : "Bahasa Indonesia" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", expected === "id" ? "en" : "id");
});

test("largest text size keeps the layout without horizontal scroll", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "32 px" }).click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const body = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(body).toBeGreaterThanOrEqual(31);
});

for (const theme of ["Terang|Light", "Gelap|Dark", "Kontras tinggi|High contrast"]) {
  test(`no serious accessibility violations (${theme})`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: new RegExp(`^(${theme})$`) }).click();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test("PWA manifest is served and installable basics are present", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toContain("REGAIN");
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBeTruthy();
  expect((await request.get("/sw.js")).ok()).toBeTruthy();
});
