/**
 * Camera and microphone failures an elderly user can hit. Headless browsers cannot show a permission prompt, so the
 * browser's own error is simulated exactly as browsers report it (DOMException names from the Media Capture spec).
 */
import { expect, test, type Page } from "@playwright/test";

async function failMedia(page: Page, name: "NotAllowedError" | "NotReadableError" | "NotFoundError") {
  await page.addInitScript((n) => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("simulated", n); };
  }, name);
}

test("camera permission refused: plain explanation, per-browser recovery steps, retry and back", async ({ page }) => {
  await failMedia(page, "NotAllowedError");
  await page.goto("/#/latihan?ex=open_hand");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  const alert = page.getByTestId("stage").getByRole("alert");
  await expect(alert).toContainText(/Izin kamera ditolak|Camera permission was denied/);
  await expect(alert).toContainText(/Cara mengizinkan kamera|How to allow the camera/);
  await expect(alert.getByRole("button", { name: /Coba lagi|Try again/ })).toBeVisible();
  await alert.getByRole("button", { name: /^(Kembali|Back)$/ }).click();
  await expect(page.getByRole("heading", { name: /Latihan hari ini|Today's exercise/ })).toBeVisible();
});

test("camera in use by another app", async ({ page }) => {
  await failMedia(page, "NotReadableError");
  await page.goto("/#/latihan?ex=open_hand");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await expect(page.getByTestId("stage").getByRole("alert")).toContainText(/dipakai aplikasi lain|Another app is using the camera/);
});

test("no camera", async ({ page }) => {
  await failMedia(page, "NotFoundError");
  await page.goto("/#/pengaturan");
  await page.getByRole("button", { name: /Nyalakan kamera|Turn on camera/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Kamera tidak ditemukan|No camera found/ })).toBeVisible();
});

test("microphone permission refused in the device check shows recovery steps", async ({ page }) => {
  await failMedia(page, "NotAllowedError");
  await page.goto("/#/pengaturan");
  await page.getByRole("button", { name: /Rekam percobaan|Record a test/ }).click();
  const a = page.getByRole("alert").filter({ hasText: /Izin mikrofon ditolak|Microphone permission was denied/ });
  await expect(a).toBeVisible();
  await expect(a).toContainText(/mikrofon|microphone/);
});
