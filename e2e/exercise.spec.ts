import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";

// Runs only in the `camera-chromium` project (see playwright.config.ts testMatch), which feeds a dataset video as the webcam.
test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");

test("live exercise: camera → on-device MediaPipe → calibrated reps, with a performance record", async ({ page }, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  const hud = page.getByTestId("hud");
  await expect(hud).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await expect.poll(async () => Number(await hud.getAttribute("data-fps")), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(page.getByText(/Mode demo|Demo mode/)).toBeVisible();
  // After auto-calibration (8 s) the runner counts repetitions of the looping hand-opening video.
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 70_000 })
    .toBeGreaterThanOrEqual(1);
  const fps = Number(await hud.getAttribute("data-fps"));
  const infer = Number(await hud.getAttribute("data-infer"));
  const delegate = await hud.getAttribute("data-delegate");
  await info.attach("perf.json", { body: JSON.stringify({ fps, inferMs: infer, delegate }), contentType: "application/json" });
  console.log(`browser perf: ${fps} FPS, ${infer} ms/frame, delegate=${delegate}`);
  expect(errors).toEqual([]);
});
