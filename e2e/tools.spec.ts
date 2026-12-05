/**
 * M13 tools smoke (desktop Chromium and phone WebKit): communication board, mood & fatigue journal (shared, lighter
 * session), "use your weak hand" log, on-screen function test by touch, phone-as-sensor with synthetic orientation
 * events, EMG simulator, swallowing & walking education with therapist reminders. Largest text and dark theme.
 */
import { expect, test } from "@playwright/test";
import { applyPrefs, clippedControls, expectNoSeriousA11y, horizontalOverflow, markOnboarded, registerViaApi } from "./helpers";

const H = { origin: "https://localhost" };

test("communication board: speak a tile, add a family tile, works at the largest text in dark mode", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Bu AAC");
  await markOnboarded(page.request, user.id);
  await applyPrefs(page, { theme: "dark", textAuto: false, textScale: 1.6 }, "/#/papan");
  await expect(page.getByRole("heading", { name: /Papan komunikasi|Communication board/ })).toBeVisible();
  await page.locator('[data-testid="aac-tile"][data-id="thirsty"]').click();
  await expect(page.getByTestId("aac-last")).toContainText(/Saya haus|I am thirsty/);
  for (const b of await page.getByTestId("aac-tile").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await page.getByRole("button", { name: /Ubah papan|Edit the board/ }).click();
  await page.getByLabel(/Kalimat yang diucapkan|Words to say/).fill("Tolong nyalakan TV");
  await page.getByRole("button", { name: /^(Tambahkan|Add)$/ }).click();
  await expect(page.getByTestId("aac-tile").filter({ hasText: "Tolong nyalakan TV" })).toBeVisible();
  await page.getByRole("button", { name: /Hapus "Saya kedinginan"|Remove "I am cold"/ }).click();
  await expect(page.locator('[data-testid="aac-tile"][data-id="cold"]')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("aac-tile").filter({ hasText: "Tolong nyalakan TV" })).toBeVisible(); // stored on the device
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}`)).json()).profile.extra.aac?.hidden ?? []).toContain("cold");
  await expectNoSeriousA11y(page, "aac dark largest");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  expect(await clippedControls(page)).toEqual([]);
});

test("journal: emoji scales, shared with the family, a tiring day makes the exercise lighter", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Pak Jurnal");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/jurnal");
  await page.getByTestId("mood-3").click();
  await page.getByTestId("fatigue-10").click();
  await page.getByRole("button", { name: /^(Simpan|Save)$/ }).click();
  await expect(page.getByText(/Tersimpan dan dibagikan|Saved and shared/)).toBeVisible();
  await expect(page.getByText(/Hari ini latihan lebih ringan|A lighter session today/)).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/symptoms`)).json())[0]?.mood, { timeout: 20_000 }).toBe(3);
  await page.goto("/#/latihan?ex=open_hand");
  await expect(page.getByText(/gerakan saja \(biasanya|movements today \(usually/)).toBeVisible();
  await page.goto("/#/");
  await expect(page.getByText(/Hari ini latihan lebih ringan|A lighter session today/)).toBeVisible();
});

test("weak hand: log a task with the weak hand and see today's score", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Bu Tangan");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/tangan-lemah");
  await expect(page.getByRole("heading", { name: /Pakai tangan yang lemah|Use your weak hand/ })).toBeVisible();
  await page.getByRole("button", { name: /Sudah saya lakukan|I did it/ }).first().click();
  await page.getByRole("button", { name: /^(Simpan|Save)$/ }).click();
  await expect(page.getByText("25%").first()).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/assessments?kind=weak_hand`)).json()).length, { timeout: 20_000 }).toBeGreaterThan(0);
});

test("function test by touch: lift a block over the wall; synced for the therapist's trend", async ({ page, isMobile, browserName }) => {
  // Playwright's mouse drag does not produce pointer events in WebKit's iPhone emulation; real touch is in DEVICE_CHECKS.
  test.skip(isMobile && browserName === "webkit", "mouse drag is not emulated as touch in mobile WebKit");
  const { user } = await registerViaApi(page.request, "patient", "Pak Balok");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/tes-fungsi");
  await expect(page.getByText(/Tes versi aplikasi|App-based test/)).toBeVisible();
  await page.getByText(/^(Kiri|Left)$/).click();
  await page.getByRole("button", { name: /Mulai tes|Start the test/ }).click();
  const board = page.getByTestId("ft-board");
  await expect(board).toBeVisible();
  const box = (await board.boundingBox())!;
  const blocks = page.locator(".ft-item.ft-blocks");
  for (let k = 0; k < 2; k++) {
    const b = (await blocks.first().boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.2, { steps: 5 });
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2, { steps: 5 });
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.7, { steps: 5 });
    await page.mouse.up();
  }
  await expect(board).toHaveAttribute("data-count", "2");
  await page.getByRole("button", { name: /^(Selesai|Finish)$/ }).click();
  await expect(page.getByTestId("ft-result")).toHaveAttribute("data-value", "2");
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/reps?exercise_slug=ft_blocks`)).json())[0]?.features.blocks, { timeout: 20_000 }).toBe(2);
});

test("phone as a sensor: counts elbow bends from orientation events; laptops are told plainly", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "synthetic DeviceOrientationEvent dispatch");
  await page.goto("/#/sensor");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  // Rest for a moment, then three bends of ~80°.
  await page.evaluate(async () => {
    const send = (beta: number) => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { beta, gamma: 0, alpha: 0 }));
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 40; i++) { send(5); await wait(80); }
    for (let rep = 0; rep < 3; rep++) {
      for (let k = 0; k <= 25; k++) { send(5 + 80 * Math.sin((Math.PI * k) / 25)); await wait(60); }
      for (let k = 0; k < 10; k++) { send(5); await wait(60); }
    }
  });
  await expect(page.getByTestId("sensor-stats")).toHaveAttribute("data-reps", "3");
  await page.goto("/#/");
  await page.goto("/#/sensor");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await expect(page.getByText(/tidak memiliki sensor gerak|has no motion sensor/)).toBeVisible({ timeout: 15_000 });
});

test("EMG simulator: calibrate, play, earn a star", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/otot");
  await expect(page.getByText(/Simulasi|Simulation/).first()).toBeVisible();
  await page.getByRole("button", { name: /Hubungkan dan mulai|Connect and start/ }).click();
  await expect(page.getByTestId("emg-cal")).toBeVisible();
  await expect(page.getByTestId("emg-game")).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => Number(await page.getByTestId("emg-game").getAttribute("data-stars")), { timeout: 90_000 }).toBeGreaterThanOrEqual(1);
});

test("swallowing & walking: education only, therapist reminders shown", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Bu Belajar");
  await markOnboarded(page.request, user.id);
  // The therapist's reminder is stored in the patient's profile (set here through the API by the patient account).
  expect((await page.request.patch(`/api/v1/patients/${user.id}/profile`, { headers: H, data: { extra: { reminders: [{ id: "r1", kind: "swallow", times: ["07:30"], text: "Latihan menelan 5 kali", by: "therapist" }] } } })).ok()).toBe(true);
  await page.goto("/#/belajar");
  await expect(page.getByText(/Tanpa penilaian otomatis|No automatic scoring/)).toBeVisible();
  await expect(page.getByTestId("learn-reminders")).toContainText("07:30");
  await expectNoSeriousA11y(page, "learn");
});
