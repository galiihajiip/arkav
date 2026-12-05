import { expect, test } from "@playwright/test";
import { collectErrors, expectNoSeriousA11y, horizontalOverflow } from "./helpers";

test("API health and readiness through the HTTPS proxy", async ({ request }) => {
  expect((await request.get("/health")).ok()).toBeTruthy();
  expect(await (await request.get("/ready")).json()).toEqual({ status: "ok", database: "ok", redis: "ok" });
});

test("connection check: PWA → API → Postgres → UI, no console errors, service worker registers", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/#/bantuan");
  await page.getByRole("button", { name: /Cek koneksi|Check connection/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /Tersambung|Connected/ })).toHaveText(/(Tersambung|Connected).*\d+/);
  if (test.info().project.name.includes("chromium")) {
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test("language auto-detects and switches in one tap from any screen", async ({ page }, info) => {
  for (const route of ["/#/selamat-datang", "/#/darurat", "/#/pengaturan"]) {
    await page.goto(route);
    const expected = info.project.use.locale?.startsWith("id") ? "id" : "en";
    await expect(page.locator("html")).toHaveAttribute("lang", expected);
    await page.getByRole("button", { name: expected === "id" ? "English" : "Bahasa Indonesia" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", expected === "id" ? "en" : "id");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
});

test("largest text size: 32 px body, no horizontal scroll, persisted after reload", async ({ page }) => {
  await page.goto("/#/pengaturan");
  await page.getByRole("radio", { name: "32 px" }).click();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  const body = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(await body()).toBeGreaterThanOrEqual(31.9);
  await page.reload();
  expect(await body()).toBeGreaterThanOrEqual(31.9);
});

for (const theme of ["Terang|Light", "Gelap|Dark", "Kontras tinggi|High contrast"]) {
  test(`theme switch applies and passes axe (${theme})`, async ({ page }) => {
    await page.goto("/#/pengaturan");
    await page.getByRole("radio", { name: new RegExp(`^(${theme})$`) }).click();
    await expectNoSeriousA11y(page, theme);
  });
}

test("PWA manifest is installable: icons incl. maskable, standalone, shortcuts, service worker", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toContain("REGAIN");
  expect(m.display).toBe("standalone");
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBeTruthy();
  expect(m.shortcuts.map((s: { url: string }) => s.url)).toContain("/#/darurat");
  expect((await request.get("/sw.js")).ok()).toBeTruthy();
});

test("Chromium reports the PWA as installable (no installability errors)", async ({ page }, info) => {
  test.skip(!info.project.name.includes("chromium"), "installability API is Chromium-only");
  await page.goto("/");
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBeGreaterThan(0);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors).toEqual([]);
});
