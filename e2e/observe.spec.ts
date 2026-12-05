/**
 * Module M6 action observation end to end: pick an exemplar, watch it (VR-AOT avatar video, flipped to the selfie view,
 * with its source and licence shown), imagine, then do it in front of the camera. The webcam is the avatar's other-side
 * recording of the same gesture, so the comparison runs against a separate exemplar file, never against itself.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_AVATAR_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_AVATAR_CAMERA), "avatar camera not built (needs the VR-AOT exemplar videos)");

test("watch → imagine → do: the attempt is compared with the exemplar and synced as numbers", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Bu Amati");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/amati?ex=aot_reach_high&side=left");
  await expect(page.getByRole("heading", { name: "Lihat, bayangkan, lakukan" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Meraih ke atas" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Lihat contoh" }).click();
  // The exemplar plays (video), flipped to match the selfie view, with its source.
  const video = page.locator(".aot-video");
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 }).toBeGreaterThan(0.2);
  expect(await video.evaluate((v) => getComputedStyle(v).transform)).toContain("-1");
  await expect(page.getByTestId("aot-source")).toContainText("CC BY 4.0");
  // The landmark figure is the fallback view.
  await page.getByRole("button", { name: "Tampilkan gambar garis" }).click();
  await expect(page.locator(".aot-figure")).toBeVisible();
  await page.getByRole("button", { name: "Saya sudah melihat" }).click();
  await expect(page.getByTestId("aot-imagine")).toBeVisible();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Saya siap" }).click();
  // Do: count-in, record, compare.
  await expect(page.getByTestId("aot-rec")).toHaveAttribute("data-left", /^[1-9]/, { timeout: 40_000 });
  const result = page.getByTestId("aot-result");
  await expect(result).toBeVisible({ timeout: 40_000 });
  const sim = Number(await result.getAttribute("data-similarity"));
  const extent = Number(await result.getAttribute("data-extent"));
  expect(sim).toBeGreaterThan(0.4);
  expect(extent).toBeGreaterThan(0.5);
  await page.getByRole("button", { name: "Selesai dan simpan" }).click();
  await expect(page.getByTestId("aot-saved")).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
  const a = (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts[0];
  expect([a.exercise_slug, a.side, a.framing]).toEqual(["aot_reach_high", "left", "upper_body"]);
  expect(a.reps[0].features.similarity).toBeCloseTo(sim, 2);
  expect(a.summary).toMatchObject({ kind: "arm", exemplar_side: "left" });
  expect(errors).toEqual([]);
});
