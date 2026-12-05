/**
 * The main patient journey through the real UI, real API and on-device AI (fake camera = dataset video):
 * register → onboarding (7 steps, saved to the backend) → first exercise (framing → calibration → reps) → done →
 * the session reaches the server through the offline outbox. Then the same while offline: queued, then delivered.
 */
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";
import { collectErrors, passFraming, PASSWORD } from "./helpers";

test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");
test.describe.configure({ mode: "serial" });

const B = (re: string) => new RegExp(`^(${re})$`);
/** Buttons ignore a second tap within 450 ms (tremor guard), so the test pauses like a person would. */
const next = async (page: Page) => { await page.waitForTimeout(500); await page.getByRole("button", { name: B("Lanjut|Next") }).click(); };

async function runExercise(page: Page, beforeStop?: () => Promise<void>) {
  await page.getByRole("button", { name: B("Mulai|Start") }).click();
  const hud = page.getByTestId("hud");
  await expect(hud).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
  await passFraming(page);
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 75_000 })
    .toBeGreaterThanOrEqual(1);
  await beforeStop?.();
  await page.getByRole("button", { name: B("Berhenti|Stop") }).click();
  await expect(page.getByRole("heading", { name: /Latihan selesai|Exercise finished/ })).toBeVisible();
}

test("register → onboarding → first exercise → synced to the server", async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Selamat datang|Welcome/ })).toBeVisible();
  await page.getByRole("link", { name: /Buat akun|Create an account/ }).first().click();
  await page.getByRole("radio", { name: /Saya yang berlatih|I am the one practising/ }).click();
  await page.getByLabel(/Nama panggilan|Name you like/).fill("Pak Budi E2E");
  const email = `journey-${Date.now()}@example.com`;
  await page.getByLabel(/Email atau nomor HP|Email or phone/).fill(email);
  await page.getByLabel(/^(Kata sandi|Password)$/).fill(PASSWORD);
  await page.getByRole("button", { name: B("Buat akun|Create account") }).click();

  // Onboarding
  await expect(page.getByText(/Langkah 1 dari 7|Step 1 of 7/)).toBeVisible();
  await page.getByRole("radio", { name: B("Kanan|Right") }).first().click();
  await page.getByLabel(/Tahun lahir|Year of birth/).fill("1958");
  await next(page);
  await expect(page.getByText(/Langkah 2 dari 7|Step 2 of 7/)).toBeVisible();
  await page.getByRole("button", { name: /Tangan dan jari|Hand and fingers/ }).click();
  await next(page);
  await expect(page.getByText(/Langkah 3 dari 7|Step 3 of 7/)).toBeVisible();
  await page.getByRole("radio", { name: "24 px" }).click();
  await next(page);
  await expect(page.getByText(/Langkah 4 dari 7|Step 4 of 7/)).toBeVisible();
  // Consent is never pre-ticked: the patient switches it on.
  const consentSwitch = page.getByRole("switch", { name: /Simpan hasil latihan|Store practice results/ });
  await expect(consentSwitch).toHaveAttribute("aria-checked", "false");
  await consentSwitch.click();
  await expect(consentSwitch).toHaveAttribute("aria-checked", "true");
  await next(page);
  await expect(page.getByText(/Langkah 5 dari 7|Step 5 of 7/)).toBeVisible();
  await page.getByRole("button", { name: /Buat kode undangan|Create an invite code/ }).click();
  await expect(page.locator(".invite-code")).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await next(page);
  await expect(page.getByText(/Langkah 6 dari 7|Step 6 of 7/)).toBeVisible();
  await page.getByRole("button", { name: /Nyalakan kamera|Turn on camera/ }).click();
  await expect(page.getByText(/Kamera berfungsi|The camera works/)).toBeVisible({ timeout: 15_000 });
  await next(page);
  await expect(page.getByText(/Langkah 7 dari 7|Step 7 of 7/)).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Mulai latihan pertama|Start the first exercise/ }).click();

  // The server has the onboarding answers, consent and display preferences.
  await expect(page.getByRole("heading", { name: /Latihan hari ini|Today's exercise/ })).toBeVisible();
  const me = await (await page.request.get("/api/v1/auth/session")).json();
  const patient = await (await page.request.get(`/api/v1/patients/${me.user.id}`)).json();
  expect(patient.profile).toMatchObject({ affected_side: "right", birth_year: 1958, impairments: ["hand"] });
  expect(patient.profile.extra.onboarded).toBe(true);
  const consents = await (await page.request.get(`/api/v1/patients/${me.user.id}/consents`)).json();
  expect(consents.find((c: { kind: string }) => c.kind === "cloud_sync").granted).toBe(true);
  await expect.poll(async () => (await (await page.request.get("/api/v1/auth/session")).json()).user.preferences.text_scale).toBe(1.2);

  // First exercise in demo calibration mode (the fake camera loops a dataset video).
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await runExercise(page);
  await expect(page.getByText(/akan dikirim|will be sent/)).toBeVisible();
  await page.getByRole("radio", { name: /Nyaman|Comfortable/ }).click();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${me.user.id}/sessions`)).json()).items.length,
    { timeout: 20_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${me.user.id}/sessions`)).json()).items[0];
  expect(s.exercises).toEqual(["open_hand"]);
  expect(s.reps_completed).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${me.user.id}/symptoms`)).json()).length).toBe(1);
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});

test("offline: the finished exercise waits in the outbox and is delivered when back online", async ({ page, context }) => {
  test.setTimeout(360_000);
  const email = `offline-${Date.now()}@example.com`;
  const reg = await page.request.post("/api/v1/auth/register", { headers: { origin: "https://localhost" },
    data: { role: "patient", display_name: "Bu Wati E2E", email, password: PASSWORD } });
  const id = (await reg.json()).user.id;
  await page.request.patch(`/api/v1/patients/${id}/profile`, { headers: { origin: "https://localhost" }, data: { extra: { onboarded: true } } });
  await page.request.post(`/api/v1/patients/${id}/consents`, { headers: { origin: "https://localhost" }, data: { kind: "cloud_sync", granted: true } });
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  // The AI runs on the device, so the exercise itself does not need the network: the connection drops mid-exercise.
  await runExercise(page, () => context.setOffline(true));
  await page.getByRole("button", { name: /Ke beranda|Go to home/ }).click();
  await expect(page.getByText(/Tidak ada internet|No internet/)).toBeVisible();
  await expect(page.getByText(/latihan menunggu dikirim|waiting to be sent/)).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  await expect(page.getByText(/latihan menunggu dikirim|waiting to be sent/)).toBeHidden({ timeout: 15_000 });
});
