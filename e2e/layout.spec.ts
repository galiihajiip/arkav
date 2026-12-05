/**
 * Device matrix (05_ACCESSIBILITY_SPEC §6): every breakpoint, portrait and landscape, light/dark/high-contrast,
 * smallest/largest text. Asserts no horizontal scroll and the right navigation layout; saves screenshots
 * (attached to the HTML report; also written to docs/ui/screenshots/ when REGAIN_SCREENSHOTS=1).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { applyPrefs, clippedControls, horizontalOverflow, TEXT, THEMES } from "./helpers";

// Real device sizes (portrait for phones/tablets, landscape for laptops/desktops); each is also tested rotated.
const DEVICES: [number, number][] = [[360, 780], [390, 844], [768, 1024], [820, 1180], [1024, 1366], [1180, 820], [1366, 768], [1920, 1080]];
const SCREENS = ["selamat-datang", "pengaturan", "darurat", "galeri"];
const SAVE = process.env.REGAIN_SCREENSHOTS === "1";
const DIR = join(__dirname, "..", "docs", "ui", "screenshots");

for (const [w, h] of DEVICES) {
  for (const rotated of [false, true]) {
    test(`${w}×${h}${rotated ? " rotated" : ""}`, async ({ page }, info) => {
      test.setTimeout(120_000);
      if (rotated && w >= 1366) test.skip(true, "desktops are not rotated");
      const vp = rotated ? { width: h, height: w } : { width: w, height: h };
      await page.setViewportSize(vp);
      for (const theme of THEMES) {
        for (const [size, scale] of Object.entries(TEXT)) {
          await applyPrefs(page, { theme, textAuto: false, textScale: scale });
          for (const s of SCREENS) {
            await page.goto(`/#/${s}`);
            await expect(page.locator("main h1")).toBeVisible();
            expect(await horizontalOverflow(page), `${s} ${theme} ${size}`).toBeLessThanOrEqual(1);
            expect(await clippedControls(page), `${s} ${vp.width}px ${size}`).toEqual([]);
            // Navigation is beside (≥ 768 px) or below (phones) the content, never on top of it.
            const nav = await page.evaluate(() => {
              const n = document.querySelector(".nav")!.getBoundingClientRect(), m = document.querySelector(".main")!.getBoundingClientRect();
              return { side: n.top < m.bottom && n.bottom > m.top, below: n.top >= m.bottom - 1, overlap: !(n.right <= m.left + 1 || n.left >= m.right - 1 || n.top >= m.bottom - 1 || n.bottom <= m.top + 1) };
            });
            expect(nav.overlap, `${s} nav overlaps content`).toBe(false);
            expect(vp.width >= 768 ? nav.side : nav.below, `${s} at ${vp.width}`).toBe(true);
            if (theme === "light" || s === "galeri") {
              const name = `${s}-${vp.width}x${vp.height}-${theme}-${size}.png`;
              const shot = await page.screenshot({ fullPage: false });
              await info.attach(name, { body: shot, contentType: "image/png" });
              if (SAVE && [360, 768, 1366].includes(w) && !rotated) {
                mkdirSync(DIR, { recursive: true });
                await page.screenshot({ path: join(DIR, name), fullPage: false });
              }
            }
          }
        }
      }
    });
  }
}
