/**
 * Accessibility bar (docs/05_ACCESSIBILITY_SPEC.md): every screen, in light / dark / high-contrast and at the smallest
 * and largest text size, has 0 serious/critical axe violations and no horizontal scrolling.
 */
import { expect, test, type Page } from "./test";
import { applyPrefs, clippedControls, expectNoSeriousA11y, horizontalOverflow, markOnboarded, registerViaApi, TEXT, THEMES } from "./helpers";

const ANON = ["selamat-datang", "masuk", "daftar", "bantuan", "darurat", "pengaturan", "galeri", "latihan", "permainan", "wajah", "bicara", "otak", "cermin", "amati",
  "sehari-hari", "papan", "tangan-lemah", "tes-fungsi", "sensor", "otot", "jurnal", "belajar", "cek-befast"];
const PATIENT = ["", "progres", "pengaturan", "latihan", "tanya", "persetujuan", "darurat?stop=1&from=check&flags=chest_pain"];
const MEMBER = ["", "tautkan"];

async function check(page: Page, routes: string[], label: string) {
  for (const theme of THEMES) {
    for (const [size, scale] of Object.entries(TEXT)) {
      await applyPrefs(page, { theme, textAuto: false, textScale: scale });
      for (const r of routes) {
        await page.goto(`/#/${r}`);
        await expect(page.locator("main h1")).toBeVisible();
        const tag = `${label} #/${r} ${theme} ${size}`;
        await expectNoSeriousA11y(page, tag);
        expect(await horizontalOverflow(page), `${tag}: horizontal scroll`).toBeLessThanOrEqual(1);
        expect(await clippedControls(page), `${tag}: clipped`).toEqual([]);
      }
    }
  }
}

test("anonymous screens", async ({ page }) => {
  test.setTimeout(180_000);
  await check(page, ANON, "anon");
});

test("patient screens (and onboarding step 1)", async ({ page }) => {
  test.setTimeout(180_000);
  const { user } = await registerViaApi(page.request, "patient", "Ibu Ani");
  await page.goto("/#/mulai");
  await expect(page.getByText(/Langkah 1 dari 7|Step 1 of 7/)).toBeVisible();
  await expectNoSeriousA11y(page, "onboarding");
  await markOnboarded(page.request, user.id);
  await check(page, PATIENT, "patient");
});

test("caregiver screens", async ({ page }) => {
  test.setTimeout(120_000);
  await registerViaApi(page.request, "caregiver", "Sari");
  await check(page, MEMBER, "caregiver");
});

test("200% zoom equivalent: 640 px wide at the largest text keeps every screen usable", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 640, height: 720 });
  await applyPrefs(page, { textAuto: false, textScale: TEXT.largest });
  for (const r of ANON) {
    await page.goto(`/#/${r}`);
    await expect(page.locator("main h1")).toBeVisible();
    expect(await horizontalOverflow(page), `#/${r}`).toBeLessThanOrEqual(1);
    // Every button and link is at least 44 px tall (target 56) and nothing is clipped off-screen horizontally.
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main button, main a.btn, nav a, header a, header button")]
      .filter((e) => e.offsetParent !== null).map((e) => ({ t: e.innerText.slice(0, 30), h: e.getBoundingClientRect().height, r: e.getBoundingClientRect().right }))
      .filter((b) => b.h < 44 || b.r > window.innerWidth + 1));
    expect(small, `#/${r}`).toEqual([]);
  }
});

test("touch targets are at least 56 px on phones", async ({ page }, info) => {
  test.skip(!info.project.use.isMobile, "phone projects only");
  for (const r of ANON) {
    await page.goto(`/#/${r}`);
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main button, main a.btn, nav a, header a, header button, [role=radio], [role=switch]")]
      .filter((e) => e.offsetParent !== null).map((e) => ({ t: e.innerText.slice(0, 30) || e.getAttribute("aria-label"), h: Math.round(e.getBoundingClientRect().height) }))
      .filter((b) => b.h < 56));
    expect(small, `#/${r}`).toEqual([]);
  }
});

test("the chosen theme and text size really apply", async ({ page }) => {
  await applyPrefs(page, { theme: "contrast", textAuto: false, textScale: TEXT.largest }, "/#/bantuan");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("contrast");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(0, 0, 0)");
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))).toBeGreaterThanOrEqual(31.9);
  await applyPrefs(page, { theme: "light", textScale: TEXT.smallest });
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))).toBeGreaterThanOrEqual(18);
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))).toBeLessThan(18.5);
});

test("saved theme is applied before the first paint (no flash of the wrong colours)", async ({ page }) => {
  await applyPrefs(page, { theme: "dark" }, "/#/bantuan");
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtLoad: string | undefined }).__themeAtLoad = document.documentElement.dataset.theme;
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { __themeAtLoad?: string }).__themeAtLoad)).toBe("dark");
});
