/**
 * M12 daily activities with the fake camera: the VR-AOT avatar moves a can onto a box and back (CC BY 4.0, a stand-in
 * for a team-recorded cup clip; labelled as simulation). The can is found by the object detector (or marked by the hand
 * when the detector misses it), movements are segmented into reach → grasp → carry → put down, and the attempt syncs
 * with per-movement times.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_ADL_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_ADL_CAMERA), "ADL fake camera not available");
// Three models on the CPU run at ~3 fps headless; two camera tests in parallel would halve that.
test.describe.configure({ mode: "serial" });

// Headless CPU tracking runs at ~3 fps, where a sub-second grasp is sometimes missed: the E2E asks for one complete move
// with every phase (the golden-clip unit tests check both moves at 3–30 fps; real devices track on the GPU).
test("move an object: found by the camera, phases, a move synced with its times", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Pak ADL E2E");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/sehari-hari?task=adl_move_object&side=right&reps=2");
  await expect(page.getByRole("heading", { name: /Latihan kegiatan sehari-hari|Daily-activity practice/ })).toBeVisible();
  const start = page.getByRole("button", { name: /^(Mulai|Start)$/ });
  await expect(start).toBeDisabled(); // seated + companion first
  await page.getByRole("switch", { name: /Saya duduk di kursi yang stabil|I am sitting on a stable chair/ }).click();
  await page.getByRole("switch", { name: /Pendamping ada di dekat saya|A companion is nearby/ }).click();
  await start.click();
  await expect(page.getByTestId("adl-locate")).toBeVisible({ timeout: 90_000 });
  // The detector should find the can; if it does not within its window, mark it with the hand (the app's fallback).
  const fallback = page.getByRole("button", { name: /Tangan saya ada di|My hand is on the/ });
  await expect.poll(async () => {
    if (await page.getByTestId("adl-phase").isVisible()) return "run";
    if (await fallback.isVisible() && await fallback.isEnabled()) { await fallback.click().catch(() => undefined); }
    return "locate";
  }, { timeout: 60_000, intervals: [500] }).toBe("run");
  const how = (await page.locator(".adl-found").textContent()) ?? "";
  console.info(`object position: ${how}`);
  const phases = new Set<string>();
  await expect.poll(async () => {
    const ph = await page.getByTestId("adl-phase").getAttribute("data-phase").catch(() => null);
    if (ph) phases.add(ph);
    if (await page.getByRole("heading", { name: /Kegiatan selesai|Activity finished/ }).isVisible()) return 99;
    return Number(await page.getByTestId("adl-count").getAttribute("data-reps").catch(() => "0"));
  }, { timeout: 150_000, intervals: [300] }).toBeGreaterThanOrEqual(1);
  console.info(`phases seen: ${[...phases].join(", ")}; tracker ${await page.getByTestId("hud").getAttribute("data-fps").catch(() => "?")} fps`);
  expect([...phases]).toEqual(expect.arrayContaining(["reach", "grasp", "transport"]));
  console.info(`moves counted: ${await page.getByTestId("adl-count").getAttribute("data-reps").catch(() => "done")}`);
  if (!(await page.getByRole("heading", { name: /Kegiatan selesai|Activity finished/ }).isVisible())) await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByRole("heading", { name: /Kegiatan selesai|Activity finished/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("adl-summary")).toHaveAttribute("data-ok", /^[1-9]$/);
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const reps = await (await page.request.get(`/api/v1/patients/${user.id}/reps?exercise_slug=adl_move_object`)).json() as { features: Record<string, number>; outcome: string }[];
  expect(reps.length).toBeGreaterThanOrEqual(1);
  expect(reps[0]!.features).toHaveProperty("transport_ms");
  expect(reps[0]!.features).toHaveProperty("reach_ms");
  expect(reps.filter((r) => r.outcome === "rep").length).toBeGreaterThanOrEqual(1);
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});

test("cup task: safety gate, then the cup is located and the practice view runs", async ({ page }) => {
  test.setTimeout(180_000);
  const { user } = await registerViaApi(page.request, "patient", "Bu Gelas E2E");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/sehari-hari?task=adl_cup_to_mouth&side=right");
  await expect(page.getByText(/gelas plastik kosong|empty plastic cup/i).first()).toBeVisible();
  await page.getByRole("switch", { name: /Saya duduk di kursi yang stabil|I am sitting on a stable chair/ }).click();
  await page.getByRole("switch", { name: /Pendamping ada di dekat saya|A companion is nearby/ }).click();
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  const fallback = page.getByRole("button", { name: /Tangan saya ada di|My hand is on the/ });
  await expect.poll(async () => {
    if (await page.getByTestId("adl-phase").isVisible()) return "run";
    if (await fallback.isVisible() && await fallback.isEnabled()) await fallback.click().catch(() => undefined);
    return "locate";
  }, { timeout: 120_000, intervals: [500] }).toBe("run");
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByRole("heading", { name: /Kegiatan selesai|Activity finished/ })).toBeVisible();
});
