import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";
import { passFraming } from "./helpers";

// Runs only in the `camera-chromium` project (see playwright.config.ts testMatch), which feeds a dataset video as the webcam.
test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");

test("guest exercise: camera → framing → on-device MediaPipe → calibrated reps, with a performance record", async ({ page }, info) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  // The stage itself goes fullscreen (Fullscreen API, from the tap).
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.getAttribute("data-testid") ?? null)).toBe("stage");
  const hud = page.getByTestId("hud");
  await expect(hud).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await expect.poll(async () => Number(await hud.getAttribute("data-fps")), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(page.getByText(/Mode demo|Demo mode/)).toBeVisible();
  // The framing assistant starts calibration by itself once the hand has been in view for 1.5 s.
  await passFraming(page);
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 70_000 })
    .toBeGreaterThanOrEqual(1);
  const fps = Number(await hud.getAttribute("data-fps"));
  const infer = Number(await hud.getAttribute("data-infer"));
  const delegate = await hud.getAttribute("data-delegate");
  await info.attach("perf.json", { body: JSON.stringify({ fps, inferMs: infer, delegate }), contentType: "application/json" });
  console.log(`browser perf: ${fps} FPS, ${infer} ms/frame, delegate=${delegate}`);
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByText(/tersimpan di perangkat ini|saved on this device/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  expect(errors).toEqual([]);
});

test("camera unplugged mid-exercise: the stage says so and offers a retry that works", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await expect(page.getByTestId("stage")).toHaveAttribute("data-camera", "live", { timeout: 30_000 });
  await page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>(".stage-video")!;
    const track = (v.srcObject as MediaStream).getVideoTracks()[0]!;
    track.stop();
    track.dispatchEvent(new Event("ended")); // what the browser fires when a USB camera is pulled out
  });
  const alert = page.getByTestId("stage").getByRole("alert");
  await expect(alert).toContainText(/Kamera terputus|camera was disconnected/);
  await alert.getByRole("button", { name: /Coba lagi|Try again/ }).click();
  await expect(page.getByTestId("stage")).toHaveAttribute("data-camera", "live", { timeout: 30_000 });
});
