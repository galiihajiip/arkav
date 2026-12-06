/**
 * Cross-engine check (Block 16 device matrix): every main screen renders in this browser engine, Emergency is in the
 * top bar, and no page error is thrown. Light on purpose: the full a11y sweep runs on Chromium and phone WebKit.
 */
import { expect, test } from "./test";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";

const ANON = ["selamat-datang", "masuk", "daftar", "bantuan", "darurat", "pengaturan", "latihan", "permainan", "wajah", "bicara",
  "otak", "cermin", "amati", "sehari-hari", "papan", "tangan-lemah", "tes-fungsi", "sensor", "otot", "jurnal", "belajar", "cek-befast"];
const PATIENT = ["", "progres", "pengaturan", "tanya", "persetujuan"];

test("every main screen renders with Emergency in reach and no page errors", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  for (const r of ANON) {
    await page.goto(`/#/${r}`);
    await expect(page.locator("main h1"), r).toBeVisible();
    await expect(page.locator("header a[href='#/darurat']"), r).toBeVisible();
  }
  const { user } = await registerViaApi(page.request, "patient", "Engine E2E");
  await markOnboarded(page.request, user.id);
  for (const r of PATIENT) {
    await page.goto(`/#/${r}`);
    await expect(page.locator("main h1"), r || "home").toBeVisible();
  }
  // WebKit logs its own media-control icon loading ("Button failed to load, iconName = …-placard") for <video> elements;
  // that is the browser's UI, not REGAIN's code.
  expect(errors.filter((e) => !e.includes("Failed to load resource") && !/Button failed to load, iconName/.test(e))).toEqual([]);
});
