/**
 * Block 15 safety acceptance:
 * - a red-flag answer stops the session and shows the emergency path (and alerts the family via the server);
 * - Emergency is reachable from every screen (automated sweep over the router, plus the fullscreen camera stage);
 * - the Emergency page works offline;
 * - the BE-FAST self-check escalates a concerning finding and never reassures otherwise.
 * Uses the plain Playwright fixture: no `__REGAIN_SAFETY_CHECKED__` flag here.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectNoSeriousA11y, markOnboarded, registerViaApi } from "./helpers";

const H = { origin: "https://localhost" };

const ORDER = ["chest", "newWeakness", "dizzy", "pain", "fatigue"];
/** The answer buttons stay in place between questions, and a second tap within 450 ms is ignored on purpose (tremor,
 * double taps must not answer two questions). A person needs longer than that to read the next question. */
const settle = (page: Page) => page.waitForTimeout(500);
async function answerCheck(page: Page, answers: ("yes" | "no" | number)[]) {
  for (const [i, a] of answers.entries()) {
    // One question per screen; wait for each (taps closer than the tremor debounce are ignored on purpose).
    await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", ORDER[i]!);
    await settle(page);
    if (a === "yes") await page.getByTestId("sc-yes").click();
    else if (a === "no") await page.getByTestId("sc-no").click();
    else await page.getByRole("radio", { name: new RegExp(`Angka nyeri ${a} dari 10|^(Segar|Sedikit lelah|Lelah|Sangat lelah)$`) }).first().click();
  }
}

test("a red flag before practice stops the session, alerts the family, and closes practice for the day", async ({ page, browser }) => {
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Pasien Aman E2E");
  await markOnboarded(page.request, user.id);
  await page.request.post(`/api/v1/patients/${user.id}/consents`, { headers: H, data: { kind: "caregiver_alerts", granted: true } });
  const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "caregiver" } })).json();

  await page.goto("/#/latihan?ex=open_hand&side=right");
  await expect(page.getByRole("heading", { name: "Sebelum latihan" })).toBeVisible();
  await expectNoSeriousA11y(page, "symptom check");
  // Question 1: chest pain → yes. The check ends at once.
  await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "chest");
  await page.getByTestId("sc-yes").click();

  await expect(page).toHaveURL(/#\/darurat\?stop=1/);
  await expect(page.getByTestId("sos-stop")).toContainText("Hentikan latihan");
  await expect(page.getByTestId("sos-stop")).toContainText("nyeri dada");
  // Calling 119 is the first action; the onset time was recorded automatically.
  const firstLink = page.locator("main a[href^='tel:']").first();
  await expect(firstLink).toHaveAttribute("href", "tel:119");
  await expect(page.getByTestId("sos-onset")).toContainText("Gejala dicatat mulai pukul");
  await expect(page.getByText("Keluarga dan terapis diberi tanda bahaya.")).toBeVisible();
  await expectNoSeriousA11y(page, "emergency stop mode");

  // The server turned the red flag into an urgent alert the caregiver sees.
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/alerts`)).json())
    .map((a: { kind: string; severity: string }) => `${a.kind}:${a.severity}`), { timeout: 20_000 }).toContain("red_flag:urgent");
  const cctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: "id-ID" });
  const cg = await cctx.newPage();
  await registerViaApi(cg.request, "caregiver", "Keluarga Aman E2E");
  expect((await cg.request.post("/api/v1/links/accept", { headers: H, data: { code: inv.code } })).ok()).toBe(true);
  await cg.goto(`/#/pasien/${user.id}`);
  await expect(cg.getByText(/Tanda bahaya dilaporkan/)).toBeVisible();
  await cctx.close();

  // Movement practice stays closed today (every movement module), until a health worker's permission is confirmed.
  for (const r of ["latihan", "permainan", "cermin", "sehari-hari"]) {
    await page.goto(`/#/${r}`);
    await expect(page.getByRole("heading", { name: "Latihan gerak ditutup hari ini" })).toBeVisible();
  }
  await page.getByTestId("sc-override").click();
  await page.getByRole("button", { name: "Ya, sudah diizinkan" }).click();
  await expect(page.getByRole("heading", { name: "Latihan gerak ditutup hari ini" })).toBeHidden();
  expect(errors).toEqual([]);
});

test("pain 8 means rest today; tiredness means a lighter session", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Pasien Nyeri E2E");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/latihan?ex=open_hand&side=right");
  await answerCheck(page, ["no", "no", "no", 8]);
  await expect(page.getByRole("heading", { name: "Istirahat dulu hari ini" })).toBeVisible();
  await expect(page.getByText(/Nyeri 8 dari 10/)).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/alerts`)).json())
    .map((a: { kind: string }) => a.kind), { timeout: 20_000 }).toContain("high_pain");

  // A guest on another device: tired → lighter session, then the exercise opens with fewer repetitions.
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto("/#/latihan?ex=open_hand&side=right");
  await page.reload();
  await answerCheck(page, ["no", "no", "no", 2]);
  await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "fatigue");
  await page.waitForTimeout(500);
  await page.getByRole("radio", { name: "Lelah", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kita buat lebih ringan hari ini" })).toBeVisible();
  await page.getByTestId("sc-continue").click();
  await expect(page.getByRole("heading", { name: "Latihan hari ini" })).toBeVisible();
  await expect(page.getByText("Hari ini latihan lebih ringan")).toBeVisible();
});

test("the fullscreen camera stage always offers Emergency, and leaving through it stops the camera", async ({ page }) => {
  test.setTimeout(120_000); // starts the camera stage twice (model loading is slow under full-suite load)
  await page.addInitScript(() => { (window as unknown as { __REGAIN_SAFETY_CHECKED__: boolean }).__REGAIN_SAFETY_CHECKED__ = true; });
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  // The stage always offers Emergency (the app's top bar is covered by the fullscreen stage).
  const sos = page.getByTestId("stage-emergency");
  await expect(sos).toBeVisible({ timeout: 30_000 });
  await expect(sos).toHaveAttribute("href", "#/darurat");
  await page.getByRole("button", { name: /^(Kembali|Berhenti)$/ }).last().click();
  // Straight back to setup (no reps): open the stage again and use Emergency from it.
  await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
  await page.getByTestId("stage-emergency").click();
  await expect(page).toHaveURL(/#\/darurat/);
  await expect(page.getByTestId("stage")).toHaveCount(0);
});

test("Emergency is one tap away on every route, for guests and patients", async ({ page }) => {
  const routes = ["/", "/darurat", "/selamat-datang", "/masuk", "/daftar", "/mulai", "/progres", "/pengaturan", "/bantuan", "/tautkan", "/permainan",
    "/wajah", "/bicara", "/otak", "/cermin", "/amati", "/sehari-hari", "/papan", "/tangan-lemah", "/tes-fungsi", "/sensor", "/otot",
    "/jurnal", "/belajar", "/tanya", "/latihan", "/cek-befast", "/persetujuan", "/galeri", "/demo", "/tidak-ada"];
  // The router must not gain a screen this sweep does not know about (parameter routes are covered by their parents).
  const src = readFileSync(join(__dirname, "../apps/web/src/app/router.ts"), "utf8");
  const declared = [...src.matchAll(/^\s+\w+: "(\/[^"]*)",$/gm)].map((m) => m[1]!).filter((p) => !p.includes(":"));
  expect(declared.filter((p) => !routes.includes(p))).toEqual([]);
  for (const who of ["guest", "patient"] as const) {
    if (who === "patient") {
      const { user } = await registerViaApi(page.request, "patient", "Pasien Sapu E2E");
      await markOnboarded(page.request, user.id);
    }
    for (const r of routes) {
      await page.goto(`/#${r}`);
      const link = page.locator("header a[href='#/darurat']");
      await expect(link, `${who} ${r}`).toBeVisible();
    }
  }
});

test("the Emergency page works offline, with the operator card", async ({ page, context }) => {
  const { user } = await registerViaApi(page.request, "patient", "Budi Offline E2E");
  await markOnboarded(page.request, user.id);
  await page.request.patch(`/api/v1/patients/${user.id}/profile`, { headers: H, data: {
    birth_year: 1960, emergency: { family_name: "Sari", family_phone: "0812 3456 7890", address: "Jl. Mawar 1", blood_thinner: "yes" } } });
  await page.goto("/#/");
  await expect(page.getByRole("heading", { name: /Halo/ })).toBeVisible();
  await context.setOffline(true);
  await page.goto("/#/darurat").catch(() => undefined);
  await page.evaluate(() => { location.hash = "#/darurat"; });
  await expect(page.getByRole("heading", { name: "Darurat" })).toBeVisible();
  await expect(page.getByTestId("sos-call")).toHaveAttribute("href", "tel:119");
  await expect(page.getByTestId("sos-call-family")).toHaveAttribute("href", "tel:081234567890");
  await expect(page.getByTestId("sos-call-family")).toContainText("Telepon Sari");
  await page.getByTestId("sos-sign-face").click();
  await page.getByTestId("sos-sign-arm").click();
  const card = page.getByTestId("sos-operator");
  await expect(card).toContainText("Budi Offline E2E");
  await expect(card).toContainText("Jl. Mawar 1");
  await expect(card).toContainText("Wajah, Lengan");
  await expect(card).toContainText("Obat pengencer darah");
  await page.getByTestId("sos-show-big").click();
  await expect(page.getByTestId("sos-big")).toBeVisible();
  await context.setOffline(false);
});

test("BE-FAST self-check: a concerning answer escalates; otherwise it never reassures", async ({ page }) => {
  test.setTimeout(120_000); // two full runs with the camera and a microphone recording
  const errors = collectErrors(page);
  await page.goto("/#/cek-befast");
  await expect(page.getByRole("heading", { name: "Cek mandiri BE-FAST" })).toBeVisible();
  await expect(page.locator("main a[href='tel:119']").first()).toBeVisible();
  await expectNoSeriousA11y(page, "befast intro");

  // Run 1: the camera steps are skipped (not measured) → the person is asked; face droop "yes" → escalate.
  await page.getByTestId("bf-start").click();
  await expect(page.getByTestId("bf-stage")).toHaveAttribute("data-step", "face", { timeout: 30_000 });
  await page.getByTestId("bf-skip").click();
  await expect(page.getByTestId("bf-stage")).toHaveAttribute("data-step", "arm");
  await page.waitForTimeout(500); // same button: a second tap within 450 ms is ignored (tremor debounce)
  await page.getByTestId("bf-skip").click();
  await expect(page.getByText("Kamera belum bisa memeriksa langkah ini.")).toBeVisible();
  await expect(page.getByText(/satu sisi wajah turun/)).toBeVisible();
  await page.getByTestId("bf-yes").click();             // face: one side droops
  await expect(page.getByText(/satu lengan turun/)).toBeVisible();
  await settle(page);
  await page.getByTestId("bf-no").click();              // arm
  await page.getByTestId("bf-cannot").click();          // speech: cannot speak
  for (const q of [/sempoyongan/, /penglihatan kabur/, /sakit kepala hebat/]) { // balance, eyes, headache
    await expect(page.getByTestId("bf-question")).toContainText(q);
    await settle(page);
    await page.getByTestId("bf-no").click();
  }
  await expect(page).toHaveURL(/#\/darurat\?stop=1&from=befast&signs=F%2CS|signs=F,S/);
  await expect(page.getByTestId("sos-sign-face")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("sos-sign-speech")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("sos-sign-arm")).toHaveAttribute("aria-pressed", "false");

  // Run 2: everything "no" (speech judged from the recording) → no reassurance, 119 still offered.
  await page.goto("/#/cek-befast");
  await page.getByTestId("bf-start").click();
  await expect(page.getByTestId("bf-stage")).toHaveAttribute("data-step", "face", { timeout: 30_000 });
  await page.getByTestId("bf-skip").click();
  await expect(page.getByTestId("bf-stage")).toHaveAttribute("data-step", "arm");
  await page.waitForTimeout(500); // same button: a second tap within 450 ms is ignored (tremor debounce)
  await page.getByTestId("bf-skip").click();
  await expect(page.getByText(/satu sisi wajah turun/)).toBeVisible();
  await page.getByTestId("bf-no").click();
  await expect(page.getByText(/satu lengan turun/)).toBeVisible();
  await settle(page);
  await page.getByTestId("bf-no").click();
  await page.getByTestId("bf-record").click();
  await expect(page.getByText(/Apakah bicaranya pelo/)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("bf-no").click();
  for (const q of [/sempoyongan/, /penglihatan kabur/, /sakit kepala hebat/]) {
    await expect(page.getByTestId("bf-question")).toContainText(q);
    await settle(page);
    await page.getByTestId("bf-no").click();
  }
  await expect(page.getByTestId("bf-none")).toContainText("tidak bisa memastikan tidak ada stroke");
  await expect(page.locator("main")).not.toContainText(/baik-baik saja|normal/i);
  await expect(page.locator("main a[href='tel:119']").first()).toBeVisible();
  await expectNoSeriousA11y(page, "befast result");
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});
