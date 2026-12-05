/**
 * M11 end to end with the fake camera (dataset "opening the hand" video): a verified therapist runs a calibration
 * session for the patient on their own device and labels each movement live → a personal model is trained in the browser
 * and stored → the patient practises and the model scores or abstains on each repetition → the therapist sees the model,
 * reviews the queue (replay + why), labels, and retrains a new version.
 */
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, passFraming, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");
const H = { origin: "https://localhost" };

async function labelUntilDone(page: Page, max = 30) {
  // Alternate labels so the model has both classes: complete, complete, incomplete, compensation, …
  const order = ["Lengkap|Complete", "Lengkap|Complete", "Belum lengkap|Incomplete", "Kompensasi|Compensation"];
  let n = 0;
  const done = page.getByRole("heading", { name: /Kalibrasi selesai|Calibration finished/ });
  while (n < max && !(await done.isVisible())) {
    const labeller = page.getByTestId("labeller");
    const seen = await labeller.waitFor({ state: "visible", timeout: 60_000 }).then(() => true).catch(() => false);
    if (!seen) break;
    await labeller.getByRole("button", { name: new RegExp(`^(${order[n % order.length]})$`) }).click({ timeout: 5_000 }).catch(() => undefined);
    n++;
  }
  return n;
}

test("therapist calibrates → personal model → patient scored or abstained → review queue → retrain", async ({ page, browser }) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Bu Model E2E");
  await markOnboarded(page.request, user.id);
  const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "therapist" } })).json();

  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID", permissions: ["camera"] });
  const tp = await ctx.newPage();
  const th = await registerViaApi(tp.request, "therapist", "Terapis Model E2E");
  const admin = await ctx.request.post("/api/v1/auth/login", { headers: H, data: { login: "admin@demo.example.com", password: "regain-demo-2026", transport: "bearer" } });
  test.skip(!admin.ok(), "demo admin missing (run make seed-demo)");
  const token = (await admin.json()).token;
  expect((await ctx.request.post(`/api/v1/admin/users/${th.user.id}/verify`, { headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);
  expect((await tp.request.post("/api/v1/links/accept", { headers: H, data: { code: inv.code } })).ok()).toBe(true);

  // 1. Calibration on the therapist's device, labelled live.
  await tp.goto(`/#/pasien/${user.id}`);
  await expect(tp.getByRole("heading", { name: /Model pribadi|Personal models/ })).toBeVisible();
  await tp.goto(`/#/latihan?ex=open_hand&side=right&autocal=1&calibrate=1&patient=${user.id}&caution=careful&n=6`);
  await expect(tp.getByRole("heading", { name: /Sesi kalibrasi model pribadi|calibration session/i })).toBeVisible();
  await tp.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await passFraming(tp);
  const labelled = await labelUntilDone(tp);
  expect(labelled).toBeGreaterThanOrEqual(4);
  await expect(tp.getByRole("heading", { name: /Kalibrasi selesai|Calibration finished/ })).toBeVisible({ timeout: 60_000 });
  // The last movement(s) are labelled on the result page, then the therapist saves and trains.
  for (const row of await tp.getByTestId("cal-unlabelled").all()) await row.getByRole("button", { name: /^(Belum lengkap|Incomplete)$/ }).click();
  await expect(tp.getByTestId("cal-unlabelled")).toHaveCount(0);
  await tp.getByTestId("cal-save").click();
  await expect(tp.getByTestId("cal-result")).toHaveAttribute("data-version", "1", { timeout: 60_000 });
  const models = await (await tp.request.get(`/api/v1/patients/${user.id}/personal-models`)).json();
  expect(models).toHaveLength(1);
  expect(models[0].model.train.z.length).toBeGreaterThanOrEqual(4);
  expect(models[0].metrics.caution).toBe("careful");
  const lab = await (await tp.request.get(`/api/v1/patients/${user.id}/reps?labelled=true`)).json();
  expect(lab.length).toBeGreaterThanOrEqual(4);
  expect(Object.keys(lab[0].features).some((k: string) => k.startsWith("cf_"))).toBe(true);

  // 2. The patient practises; the model scores each repetition or abstains (neutral word, sent for review).
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await passFraming(page);
  await expect(page.getByTestId("verdict")).toBeVisible({ timeout: 120_000 });
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 120_000 }).toBeGreaterThanOrEqual(3);
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await expect(page.getByText(/model pribadi versi 1|personal model version 1/)).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(2);
  const reps = await (await page.request.get(`/api/v1/patients/${user.id}/reps?labelled=false`)).json() as { personal_score: number | null; abstained: boolean; outcome: string }[];
  const judged = reps.filter((r) => r.outcome === "rep");
  expect(judged.length).toBeGreaterThanOrEqual(3);
  expect(judged.every((r) => r.personal_score !== null)).toBe(true);
  console.info(`patient reps: ${judged.length}, abstained: ${judged.filter((r) => r.abstained).length}`);

  // 3. Therapist: model on the patient page, the review queue with replay and reasons, label, retrain → version 2.
  await tp.goto(`/#/pasien/${user.id}`);
  await expect(tp.getByTestId("pm-open_hand-right")).toContainText(/Model v1/);
  await tp.getByRole("link", { name: /Tinjau gerakan|Review movements/ }).click();
  const item = tp.getByTestId("review-item").first();
  await expect(item).toBeVisible();
  await expect(item).toContainText(/Paling mirip|Closest labelled/);
  await item.getByRole("button", { name: /Lihat gerakan|Watch/ }).click();
  await expect(tp.getByRole("img", { name: /Rekaman gerakan tangan|Hand movement replay/ })).toBeVisible();
  const before = await tp.getByTestId("review-item").count();
  await item.getByRole("button", { name: /^(Lengkap|Complete)$/ }).click();
  await expect(tp.getByTestId("review-item")).toHaveCount(Math.max(0, before - 1 + (before > 20 ? 1 : 0)));
  await tp.getByRole("button", { name: /Latih ulang dengan 1 label baru|Retrain with 1 new labels/ }).click();
  await expect(tp.getByText(/Model versi 2 tersimpan|Model version 2 saved/)).toBeVisible({ timeout: 30_000 });
  const v2 = await (await tp.request.get(`/api/v1/patients/${user.id}/personal-models`)).json();
  expect(v2[0].version).toBe(2);
  expect(v2[0].n_reps).toBe(models[0].n_reps + 1);
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
  await ctx.close();
});
