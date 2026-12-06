/**
 * Brand (logo): every icon the page and the manifest point to exists, the top-bar logo takes its colour from the theme
 * (green on light, white on dark and high contrast), and the first screens carry the hero.
 */
import { expect, test } from "./test";
import { applyPrefs } from "./helpers";

test("favicon, app icons, badge and social card all resolve", async ({ page, request }) => {
  await page.goto("/");
  const hrefs = await page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>("link[rel~='icon'], link[rel='apple-touch-icon'], link[rel='shortcut icon']")].map((l) => l.getAttribute("href")!));
  expect(hrefs).toEqual(expect.arrayContaining(["/icons/icon.svg", "/favicon.ico", "/icons/apple-touch-icon.png"]));
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.theme_color).toBe("#366452");
  const urls = new Set<string>([...hrefs, "/icons/badge-96.png", "/brand/og-image.png", "/brand/regain-wordmark-green.svg", ...manifest.icons.map((i: { src: string }) => i.src),
    ...manifest.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons.map((i) => i.src))]);
  for (const u of urls) {
    const r = await request.get(u);
    expect(r.status(), u).toBe(200);
    expect(r.headers()["content-type"], u).toMatch(/^image\//);
  }
  expect(await page.locator('meta[property="og:image"]').getAttribute("content")).toBe("/brand/og-image.png");
});

test("the top-bar logo is a link home with an accessible name and follows the theme colour", async ({ page }) => {
  await page.goto("/#/selamat-datang");
  const link = page.getByRole("link", { name: /^REGAIN, (ke beranda|go to home|home)/i });
  await expect(link).toBeVisible();
  const colour = () => page.locator("header .logo").evaluate((el) => getComputedStyle(el).color);
  await applyPrefs(page, { theme: "light" });
  await expect.poll(colour).toBe("rgb(54, 100, 82)");       // the logo's own green, #366452
  await applyPrefs(page, { theme: "dark" });
  await expect.poll(colour).toBe("rgb(255, 255, 255)");
  await applyPrefs(page, { theme: "contrast" });
  await expect.poll(colour).toBe("rgb(255, 255, 255)");
});

test("Welcome, Login and Register show the logo hero; Welcome adds the tagline", async ({ page }) => {
  await page.goto("/#/selamat-datang");
  await expect(page.getByTestId("hero")).toContainText("Regain what matters.");
  await expect(page.getByTestId("hero").getByRole("img", { name: "REGAIN" })).toBeVisible();
  for (const r of ["masuk", "daftar"]) {
    await page.goto(`/#/${r}`);
    await expect(page.getByTestId("hero").getByRole("img", { name: "REGAIN" })).toBeVisible();
  }
});
