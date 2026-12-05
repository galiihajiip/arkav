/**
 * Brain practice with hand pointing (M5 optional camera input): the fake camera shows a real hand (exercise dataset),
 * the on-device hand tracker drives the big cursor over the board, and touch keeps working at the same time.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";

test.skip(!existsSync(FAKE_CAMERA), "fake camera not built");

test("hand pointing: the cursor follows the hand over the board; touch still works", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/#/otak?seed=9&pointer=hand");
  await page.getByRole("button", { name: /Mencari gambar/ }).click();
  await page.getByRole("button", { name: /^Mulai$/ }).click();
  const cursor = page.getByTestId("pointer-cursor");
  await expect(cursor).toBeVisible({ timeout: 45_000 });
  const a = await cursor.boundingBox();
  await page.waitForTimeout(1500);
  const b = await cursor.boundingBox();
  expect(a && b).toBeTruthy();
  // The hand in the video opens and closes, so the fingertip (and the cursor) moves.
  expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(1);
  // Touch still works alongside pointing.
  for (const c of await page.getByTestId("search-grid").locator('[data-target="1"]').all()) await c.click();
  await expect(page.getByTestId("cog-feedback")).toBeVisible();
});
