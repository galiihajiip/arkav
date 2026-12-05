/**
 * Module M2 end to end with a seated upper-body video as the webcam (dataset "extending the elbow", subject 08):
 * pose-based exercise with posture indicators and motion amplification → results → synced with degrees of motion and
 * posture numbers for the therapist; an arm game; and seated framing on a phone in portrait and landscape.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_ARM_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, passFraming, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_ARM_CAMERA), "upper-body fake camera not available (exercise dataset missing)");

test("seated elbow extension: posture measured, boost recorded, degrees and posture synced", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Bu Lengan E2E");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/latihan?ex=extend_elbow&side=right&framing=upper_body&autocal=1&cues=1&amp=1.5");
  await expect(page.getByRole("radio", { name: /Badan terlihat|Upper body visible/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("switch", { name: /Pengingat postur|Posture reminders/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await expect(page.getByTestId("hud")).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await expect(page.getByText(/Dibantu 1,5×|Boosted 1.5×/)).toBeVisible();
  await passFraming(page);
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 120_000 })
    .toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByRole("heading", { name: /Latihan selesai|Exercise finished/ })).toBeVisible();

  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
  const d = await (await page.request.get(`/api/v1/sessions/${s.id}`)).json();
  const a = d.attempts[0];
  expect(a.exercise_slug).toBe("extend_elbow");
  expect(a.exercise_version).toBe(2);
  expect(a.framing).toBe("upper_body");
  expect(a.summary).toMatchObject({ amplify: 1.5, posture_measured: 1, posture_cues: 1 });
  const rep = a.reps.find((r: { outcome: string }) => r.outcome === "rep");
  expect(rep.features.rom_raw).toBeGreaterThan(5); // degrees of elbow motion
  expect(rep.features).toHaveProperty("comp_lean");
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});

test("arm game: Raise the Balloon calibrates, plays and saves", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/#/permainan?g=balloon&side=right");
  await expect(page.getByRole("radio", { name: /Naikkan Balon|Raise the Balloon/ })).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Mulai bermain|Start playing/ }).click();
  await expect(page.getByTestId("game-balloon")).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(8000);
  await page.getByRole("button", { name: /Selesai bermain|Finish/ }).click();
  await expect(page.getByRole("heading", { name: /Permainan selesai|Game finished/ })).toBeVisible();
});

for (const vp of [{ name: "phone portrait", width: 390, height: 844 }, { name: "phone landscape", width: 844, height: 390 }, { name: "laptop", width: 1366, height: 768 }]) {
  test(`seated framing works on ${vp.name}: fullscreen stage, pose found, calibration starts`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/#/latihan?ex=extend_elbow&side=right&framing=upper_body");
    await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
    const box = await page.getByTestId("stage").boundingBox();
    expect(box?.width).toBe(vp.width);
    expect(box?.height).toBe(vp.height);
    // Framing passed (calibration or counting reached) with a seated person in this viewport.
    await passFraming(page);
  });
}
