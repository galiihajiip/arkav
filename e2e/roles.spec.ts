/**
 * M8 role journey (Block 14 acceptance), fake hand camera: the patient completes a session and reports strong pain →
 * the caregiver sees the session, the practice calendar and the alert → the therapist sees the patient flagged in triage,
 * writes a note, exports a PDF report and a CSV, and adds an exercise to the programme → the patient sees the new plan.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, passFraming, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");
const H = { origin: "https://localhost" };

test("patient session → caregiver sees it and an alert → therapist adjusts the programme → patient sees the new plan", async ({ page, browser }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Bu Peran E2E");
  await markOnboarded(page.request, user.id);
  expect((await page.request.post(`/api/v1/patients/${user.id}/consents`, { headers: H, data: { kind: "caregiver_alerts", granted: true } })).ok()).toBe(true);
  const invC = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "caregiver" } })).json();
  const invT = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "therapist" } })).json();

  // 1. The patient practises with the camera and reports strong pain afterwards.
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await passFraming(page);
  await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 120_000 }).toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: /^(Berhenti|Stop)$/ }).click();
  await page.getByRole("radio", { name: /Nyeri sekali|Very painful/ }).click();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/alerts?open_only=true`)).json())
    .map((a: { kind: string }) => a.kind), { timeout: 30_000 }).toContain("high_pain");
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);

  // 2. The caregiver sees the session, today on the calendar, the trend, and the alert.
  const cctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const cg = await cctx.newPage();
  await registerViaApi(cg.request, "caregiver", "Anak Peran E2E");
  expect((await cg.request.post("/api/v1/links/accept", { headers: H, data: { code: invC.code } })).ok()).toBe(true);
  await cg.goto(`/#/pasien/${user.id}`);
  await expect(cg.getByText(/Nyeri tinggi dilaporkan setelah latihan/)).toBeVisible();
  await expect(cg.getByTestId("calendar").locator(".calendar-day.done").first()).toBeVisible();
  await expect(cg.getByTestId("trend-cards")).toContainText(/Tangan/);
  await expect(cg.getByText(/Membuka telapak tangan/).first()).toBeVisible();
  await cctx.close();

  // 3. The therapist: triage, note, PDF + CSV, programme change.
  const tctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const tp = await tctx.newPage();
  const th = await registerViaApi(tp.request, "therapist", "Terapis Peran E2E");
  const admin = await tctx.request.post("/api/v1/auth/login", { headers: H, data: { login: "admin@demo.example.com", password: "regain-demo-2026", transport: "bearer" } });
  test.skip(!admin.ok(), "demo admin missing (run make seed-demo)");
  const token = (await admin.json()).token;
  expect((await tctx.request.post(`/api/v1/admin/users/${th.user.id}/verify`, { headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);
  expect((await tp.request.post("/api/v1/links/accept", { headers: H, data: { code: invT.code } })).ok()).toBe(true);
  await tp.goto("/#/");
  const row = tp.getByRole("listitem").filter({ hasText: "Bu Peran E2E" });
  await expect(row.getByTestId("triage")).toHaveAttribute("data-level", "red");
  await expect(row).toContainText(/nyeri tinggi/);
  await row.getByRole("link", { name: "Bu Peran E2E" }).click();
  await tp.getByLabel("Catatan baru").fill("Nyeri setelah latihan; kurangi repetisi minggu ini.");
  await tp.getByRole("button", { name: "Simpan catatan" }).click();
  await expect(tp.getByTestId("notes")).toContainText("kurangi repetisi");
  await tp.getByRole("button", { name: "Buat laporan PDF" }).click();
  await expect(tp.getByTestId("report-ready")).toBeVisible({ timeout: 30_000 });
  const pdfHref = await tp.getByRole("link", { name: /PDF \(Bahasa Indonesia\)/ }).getAttribute("href");
  const pdf = await tp.request.get(pdfHref!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const csv = await (await tp.request.get(`/api/v1/patients/${user.id}/export.csv?kind=sessions`)).text();
  expect(csv.split("\n")[0]).toContain("session_id,started_at");
  await tp.getByRole("combobox", { name: /Tambah latihan|Add an exercise/ }).selectOption("pinch_hold");
  await tp.getByRole("button", { name: /Simpan sebagai versi baru|Save as a new version/ }).click();
  await expect(tp.getByText(/Tersimpan sebagai versi 1|Saved as version 1/)).toBeVisible();
  await tctx.close();

  // 4. The patient sees the new plan and the therapist's note.
  await page.goto("/#/");
  await expect(page.getByTestId("plan-item").filter({ hasText: /Mencubit dan menahan|Pinch and hold/ })).toBeVisible();
  await expect(page.getByTestId("streak")).toHaveAttribute("data-streak", "1");
  await page.goto("/#/progres");
  await expect(page.getByTestId("notes")).toContainText("kurangi repetisi");
  await expect(page.getByTestId("achievements").locator('[data-earned="true"]').first()).toBeVisible();
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});
