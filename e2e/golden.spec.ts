/**
 * Golden user journeys (Block 16), each in two contrasting variants: Indonesian + light + smallest text, and
 * English + dark + largest text. Real UI, real API, on-device AI with fake devices (dataset videos, landmark replay,
 * synthetic voice). No test hook skips the symptom check here: the journeys include it as a person meets it.
 *
 * 1. First open → onboarding → permissions (device check) → symptom check → first hand exercise → summary, < 2 min.
 * 2. A daily plan across hand, upper limb, face, speech, cognition and mirror → synced → the caregiver sees it.
 * 3. Offline session → reconnect → synced once (no duplicates).
 * 4. Red flag → emergency path.
 * 5. Therapist prescribes → the patient's plan updates and its Start carries the dose.
 * 6. Permission denied / camera busy / AI model download fails → plain recovery.
 * Zero console errors in every journey (deliberately failed requests excepted).
 */
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { FAKE_ARM_CAMERA, FAKE_AVATAR_CAMERA, FAKE_CAMERA, FAKE_MIC } from "./global-setup";
import { collectErrors, expectNoSeriousA11y, markOnboarded, PASSWORD, registerViaApi } from "./helpers";
import {
  deviceWith, H, L, passSymptomCheck, planHref, playBrainPractice, postCheckFine, runCameraExercise, sessions, settle,
  smileFrames, useVariant, VARIANTS,
} from "./flows";

test.skip(!existsSync(FAKE_CAMERA), "fake camera file not available (exercise dataset missing)");

const realErrors = (errors: string[]) => errors.filter((e) => !e.includes("Failed to load resource"));

async function verifiedTherapist(page: Page, name: string) {
  const ctx = await page.context().browser()!.newContext({ ignoreHTTPSErrors: true });
  const tp = await ctx.newPage();
  const th = await registerViaApi(tp.request, "therapist", name);
  const admin = await tp.request.post("/api/v1/auth/login", { headers: H, data: { login: "admin@demo.example.com", password: "regain-demo-2026", transport: "bearer" } });
  test.skip(!admin.ok(), "demo admin missing (run make seed-demo)");
  const token = (await admin.json()).token;
  expect((await tp.request.post(`/api/v1/admin/users/${th.user.id}/verify`, { headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);
  return { ctx, tp, id: th.user.id };
}

for (const v of VARIANTS) {
  test.describe(v.name, () => {
    test.beforeEach(async ({ context }) => { await useVariant(context, v); });

    test("1 · first open → onboarding → device check → symptom check → first exercise → summary in under 2 minutes", async ({ page }) => {
      test.setTimeout(300_000);
      const errors = collectErrors(page);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: L("Selamat datang", "Welcome") })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", v.lang);
      const t0 = Date.now();
      await page.getByRole("link", { name: L("Buat akun", "Create an account") }).first().click();
      await page.getByRole("radio", { name: L("Saya yang berlatih", "I am the one practising") }).click();
      await page.getByLabel(L("Nama panggilan", "Name you like")).fill(`Golden ${v.lang}`);
      await page.getByLabel(L("Email atau nomor HP", "Email or phone")).fill(`golden-${v.lang}-${Date.now()}@example.com`);
      await page.getByLabel(L("Kata sandi", "Password", true)).fill(PASSWORD);
      await page.getByRole("button", { name: L("Buat akun", "Create account", true) }).click();

      const next = async () => { await settle(page); await page.getByRole("button", { name: L("Lanjut", "Next", true) }).click(); };
      await expect(page.getByText(L("Langkah 1 dari 7", "Step 1 of 7"))).toBeVisible();
      await page.getByRole("radio", { name: L("Kanan", "Right", true) }).first().click();
      await next();
      await page.getByRole("button", { name: L("Tangan dan jari", "Hand and fingers") }).click();
      await next();
      await expect(page.getByText(L("Langkah 3 dari 7", "Step 3 of 7"))).toBeVisible();
      await next();
      const consent = page.getByRole("switch", { name: L("Simpan hasil latihan", "Store practice results") });
      await expect(consent).toHaveAttribute("aria-checked", "false"); // never pre-ticked
      await consent.click();
      await next();
      await settle(page);
      await page.getByRole("button", { name: L("Lewati", "Skip", true) }).click(); // family invite: later
      await page.getByRole("button", { name: L("Nyalakan kamera", "Turn on camera") }).click();
      await expect(page.getByText(L("Kamera berfungsi", "The camera works"))).toBeVisible({ timeout: 15_000 });
      await next();
      await settle(page);
      await page.getByRole("button", { name: L("Mulai latihan pertama", "Start the first exercise") }).click();

      await passSymptomCheck(page);
      await expect(page.getByRole("heading", { name: L("Latihan hari ini", "Today's exercise") })).toBeVisible();
      await expectNoSeriousA11y(page, `exercise setup ${v.name}`);
      // Demo calibration (autocal) so the dataset video's movement range is used; the rest is the real flow.
      await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
      await runCameraExercise(page);
      const seconds = (Date.now() - t0) / 1000;
      test.info().annotations.push({ type: "first-exercise-seconds", description: seconds.toFixed(1) });
      expect(seconds, "from 'Create account' to the exercise summary").toBeLessThan(120);
      await postCheckFine(page);
      await expectNoSeriousA11y(page, `exercise result ${v.name}`);

      const me = (await (await page.request.get("/api/v1/auth/session")).json()).user;
      await expect.poll(async () => (await sessions(page, me.id)).length, { timeout: 30_000 }).toBe(1);
      // Pre-session check and post-session check both reached the server.
      await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${me.id}/symptoms`)).json())
        .map((s: { context: string }) => s.context).sort(), { timeout: 20_000 }).toEqual(["post_session", "pre_session"]);
      expect(realErrors(errors)).toEqual([]);
    });

    test("2 · daily plan across six modules → synced → the caregiver sees every module", async ({ page, browser }) => {
      test.setTimeout(900_000);
      test.skip(![FAKE_ARM_CAMERA, FAKE_AVATAR_CAMERA].every(existsSync), "arm/avatar fake cameras not built");
      const errors = collectErrors(page);
      const { user } = await registerViaApi(page.request, "patient", `Rencana ${v.lang}`);
      await markOnboarded(page.request, user.id);
      const invC = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "caregiver" } })).json();
      const invT = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "therapist" } })).json();
      const th = await verifiedTherapist(page, `Terapis Rencana ${v.lang}`);
      expect((await th.tp.request.post("/api/v1/links/accept", { headers: H, data: { code: invT.code } })).ok()).toBe(true);
      const items = ["open_hand", "extend_elbow", "face_smile", "speech_vowel", "cog_visual_search", "mirror_arm_raise"]
        .map((s) => ({ exercise_slug: s, sets: 1, reps: 2, side: s === "speech_vowel" || s.startsWith("cog_") ? "none" : "right",
          // The seated dataset clip's elbow range only counts with the therapist's movement boost (as in arm.spec).
          ...(s === "extend_elbow" ? { amplify: 1.5, posture_cues: true } : {}) }));
      const prog = await th.tp.request.post(`/api/v1/patients/${user.id}/programmes`, { headers: H, data: { items } });
      expect(prog.status(), await prog.text()).toBe(201);
      await th.ctx.close();

      // Home lists the six modules of today's plan.
      await page.goto("/#/");
      await expect(page.getByTestId("plan-item")).toHaveCount(6, { timeout: 20_000 });
      const hrefs = {
        hand: await planHref(page, L("Membuka telapak tangan", "Opening the hand")),
        arm: await planHref(page, L("Meluruskan siku", "Extending the elbow")),
        face: await planHref(page, L("Tersenyum", "Smil")),
        speech: await planHref(page, L("aaa", "aaa")),
        cog: await planHref(page, L("Mencari gambar", "Finding pictures")),
        mirror: await planHref(page, L("Mengangkat lengan ke samping", "Raising the arm to the side")),
      };
      expect(hrefs.hand).toMatch(/#\/latihan\?ex=open_hand/); // the dose joins the link once the adaptive plan has loaded

      // Hand (this device, hand video as the camera). The symptom check comes first, once.
      await page.goto(hrefs.hand + "&autocal=1");
      await passSymptomCheck(page);
      await runCameraExercise(page);
      await postCheckFine(page);
      // Brain practice by touch.
      await page.goto(hrefs.cog + "&seed=4");
      await playBrainPractice(page);
      // Face exercise (landmark replay; the fake camera shows a hand, not a face).
      await page.addInitScript((f) => { (window as unknown as { __REGAIN_FACE_REPLAY__: unknown }).__REGAIN_FACE_REPLAY__ = f; }, smileFrames());
      await page.goto(hrefs.face);
      await page.reload();
      await settle(page);
      await page.getByRole("button", { name: L("Mulai", "Start", true) }).click();
      await expect.poll(async () => Number((await page.getByTestId("rep-count").textContent())?.match(/\d+/)?.[0] ?? 0), { timeout: 120_000 }).toBeGreaterThanOrEqual(1);
      await page.getByRole("button", { name: L("Berhenti", "Stop", true) }).click();
      await expect(page.getByRole("heading", { name: L("Latihan selesai", "Exercise finished") })).toBeVisible();

      // Speech on a "device" whose microphone plays a sustained vowel.
      const sp = await deviceWith(page, { mic: FAKE_MIC }, v);
      await sp.page.goto(hrefs.speech);
      await expect(sp.page.getByTestId("speech-prompt")).toHaveAttribute("data-task", "speech_vowel");
      // A programme item is a short set of tries ("Part n of N"): record each, then Next / Finish.
      const spDone = sp.page.getByRole("heading", { name: L("Sesi bicara selesai", "Speech session finished") });
      const recordBtn = sp.page.getByRole("button", { name: L("Rekam", "Record", true) });
      for (let i = 0; i < 6; i++) {
        await expect(recordBtn.or(spDone).first()).toBeVisible({ timeout: 15_000 });
        if (await spDone.isVisible()) break;
        await settle(sp.page);
        await recordBtn.click({ timeout: 15_000 });
        await expect(sp.page.getByTestId("speech-result")).toBeVisible({ timeout: 60_000 });
        await settle(sp.page);
        await sp.page.getByRole("button", { name: L("Lanjut|Selesai", "Next|Finish", true) }).click({ timeout: 15_000 });
      }
      await expect(sp.page.getByRole("heading", { name: L("Sesi bicara selesai", "Speech session finished") })).toBeVisible();
      await expect.poll(async () => (await sessions(page, user.id)).some((x) => x.exercises.includes("speech_vowel")), { timeout: 30_000 }).toBe(true);
      await sp.browser.close();

      // Upper limb on a "device" filming a seated person.
      const arm = await deviceWith(page, { camera: FAKE_ARM_CAMERA }, v);
      expect(hrefs.arm).toMatch(/amp=1\.5/);
      await arm.page.goto(hrefs.arm + "&side=right&framing=upper_body&autocal=1");
      await runCameraExercise(arm.page);
      await postCheckFine(arm.page);
      await expect.poll(async () => (await sessions(page, user.id)).some((x) => x.exercises.includes("extend_elbow")), { timeout: 30_000 }).toBe(true);
      await arm.browser.close();

      // Mirror therapy on a "device" filming the seated avatar (short set).
      const mir = await deviceWith(page, { camera: FAKE_AVATAR_CAMERA }, v);
      await mir.page.goto(hrefs.mirror + "&side=left&quick=1");
      await settle(mir.page);
      await mir.page.getByRole("button", { name: L("Mulai terapi cermin", "Start mirror therapy") }).click();
      await expect(mir.page.getByRole("heading", { name: L("Terapi cermin selesai", "Mirror therapy finished") })).toBeVisible({ timeout: 120_000 });
      await mir.page.getByRole("radio", { name: L("Angka nyeri 0 dari 10", "Pain 0 out of 10") }).click();
      await expect(mir.page.getByText(L("Hasil tersimpan dan akan dikirim", "Results saved and will be sent"))).toBeVisible();
      // Leave this "device" only once its outbox has delivered the session (closing a browser drops its storage).
      await expect.poll(async () => (await sessions(page, user.id)).some((x) => x.exercises.includes("mirror_arm_raise")), { timeout: 30_000 }).toBe(true);
      await mir.browser.close();

      // Everything reached the server once; the caregiver sees all six modules.
      const want = ["cog_visual_search", "extend_elbow", "face_smile", "mirror_arm_raise", "open_hand", "speech_vowel"];
      await expect.poll(async () => [...new Set((await sessions(page, user.id)).flatMap((s) => s.exercises))].sort(), { timeout: 60_000 }).toEqual(want);
      expect((await sessions(page, user.id)).length).toBe(6);
      const cctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: v.lang === "id" ? "id-ID" : "en-US" });
      await useVariant(cctx, v);
      const cg = await cctx.newPage();
      await registerViaApi(cg.request, "caregiver", `Keluarga ${v.lang}`);
      expect((await cg.request.post("/api/v1/links/accept", { headers: H, data: { code: invC.code } })).ok()).toBe(true);
      await cg.goto(`/#/pasien/${user.id}`);
      const trends = cg.getByTestId("trend-cards");
      for (const m of [L("Tangan", "Hand"), L("Lengan", "Arm|Upper"), L("Wajah", "Face"), L("Bicara", "Speech"), L("Otak", "Brain"), L("Cermin", "Mirror")]) {
        await expect(trends).toContainText(m);
      }
      await expectNoSeriousA11y(cg, `caregiver patient page ${v.name}`);
      await cctx.close();
      expect(realErrors(errors)).toEqual([]);
    });

    test("3 · offline session → reconnect → synced exactly once", async ({ page, context }) => {
      test.setTimeout(300_000);
      const errors = collectErrors(page);
      const { user } = await registerViaApi(page.request, "patient", `Offline ${v.lang}`);
      await markOnboarded(page.request, user.id);
      await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
      await passSymptomCheck(page);
      await settle(page);
      await page.getByRole("button", { name: L("Mulai", "Start", true) }).click();
      await expect(page.getByTestId("hud")).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
      await context.setOffline(true); // the AI runs on the device: practice continues without a network
      await page.getByTestId("rep-count").waitFor({ timeout: 90_000 }).catch(() => undefined);
      await expect.poll(() => page.getByTestId("rep-count").textContent().then((x) => Number(x?.match(/\d+/)?.[0] ?? 0)).catch(() => 0), { timeout: 120_000 }).toBeGreaterThanOrEqual(1);
      await page.getByRole("button", { name: L("Berhenti", "Stop", true) }).click();
      await postCheckFine(page);
      await page.getByRole("button", { name: L("Ke beranda", "Go to home", true) }).click();
      await expect(page.getByText(L("latihan menunggu dikirim", "waiting to be sent"))).toBeVisible();
      expect((await sessions(page, user.id)).length).toBe(0);
      await context.setOffline(false);
      await expect.poll(async () => (await sessions(page, user.id)).length, { timeout: 30_000 }).toBe(1);
      // Reload twice (each start flushes the outbox again): still exactly one session, and the outbox is empty.
      await page.reload();
      await page.reload();
      await page.waitForTimeout(3000);
      expect((await sessions(page, user.id)).length).toBe(1);
      await expect(page.getByText(L("latihan menunggu dikirim", "waiting to be sent"))).toBeHidden();
      expect(realErrors(errors)).toEqual([]);
    });

    test("4 · red flag → emergency path", async ({ page }) => {
      const errors = collectErrors(page);
      const { user } = await registerViaApi(page.request, "patient", `Darurat ${v.lang}`);
      await markOnboarded(page.request, user.id);
      await page.goto("/#/permainan");
      await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "chest");
      await settle(page);
      await page.getByTestId("sc-no").click();
      await expect(page.getByTestId("sc-question")).toHaveAttribute("data-q", "newWeakness");
      await settle(page);
      await page.getByTestId("sc-yes").click();
      await expect(page).toHaveURL(/#\/darurat\?stop=1/);
      await expect(page.locator("main a[href^='tel:']").first()).toHaveAttribute("href", "tel:119");
      await expect(page.getByTestId("sos-stop")).toContainText(L("Hentikan latihan", "Stop practising"));
      await expectNoSeriousA11y(page, `emergency stop ${v.name}`);
      await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/alerts`)).json()).map((a: { kind: string }) => a.kind),
        { timeout: 20_000 }).toContain("red_flag");
      expect(realErrors(errors)).toEqual([]);
    });

    test("5 · therapist prescribes → the patient's plan updates and Start carries the dose", async ({ page }) => {
      test.setTimeout(120_000);
      const errors = collectErrors(page);
      const { user } = await registerViaApi(page.request, "patient", `Resep ${v.lang}`);
      await markOnboarded(page.request, user.id);
      const inv = await (await page.request.post(`/api/v1/patients/${user.id}/invites`, { headers: H, data: { relation: "therapist" } })).json();
      await page.goto("/#/");
      await expect(page.getByTestId("plan-item").first()).toBeVisible();
      await expect(page.getByTestId("plan-item").filter({ hasText: L("Mencubit dan menahan", "Pinch and hold") })).toHaveCount(0);

      const th = await verifiedTherapist(page, `Terapis Resep ${v.lang}`);
      await useVariant(th.ctx, v);
      expect((await th.tp.request.post("/api/v1/links/accept", { headers: H, data: { code: inv.code } })).ok()).toBe(true);
      await th.tp.goto(`/#/pasien/${user.id}`);
      await th.tp.getByRole("combobox", { name: L("Tambah latihan", "Add an exercise") }).selectOption("pinch_hold");
      await th.tp.getByRole("button", { name: L("Simpan sebagai versi baru", "Save as a new version") }).click();
      await expect(th.tp.getByText(L("Tersimpan sebagai versi 1", "Saved as version 1"))).toBeVisible();
      await th.ctx.close();

      await page.reload();
      const href = await planHref(page, L("Mencubit dan menahan", "Pinch and hold"));
      expect(href).toMatch(/ex=pinch_hold/);
      expect(href).toMatch(/reps=\d+/);
      await page.getByTestId("plan-item").filter({ hasText: L("Mencubit dan menahan", "Pinch and hold") }).getByRole("link").click();
      await expect(page).toHaveURL(/ex=pinch_hold/);
      expect(realErrors(errors)).toEqual([]);
    });

    test("6 · camera refused, camera busy, AI model download fails → plain recovery", async ({ browser }) => {
      test.setTimeout(240_000);
      // A fresh device: no service worker cache that could still serve the models.
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", locale: v.lang === "id" ? "id-ID" : "en-US" });
      await useVariant(ctx, v);
      const page = await ctx.newPage();
      const errors = collectErrors(page);
      // Camera busy on the first try only; refused on a separate page below.
      await page.addInitScript(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        let first = true;
        navigator.mediaDevices.getUserMedia = async (c) => { if (first) { first = false; throw new DOMException("simulated", "NotReadableError"); } return real(c); };
      });
      // The AI model cannot be downloaded at first.
      let blockModels = true;
      await ctx.route("**/models/**", (r) => (blockModels ? r.abort() : r.continue()));
      await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
      await passSymptomCheck(page);
      await settle(page);
      await page.getByRole("button", { name: L("Mulai", "Start", true) }).click();
      const alert = page.getByTestId("stage").getByRole("alert");
      await expect(alert).toContainText(L("dipakai aplikasi lain", "using the camera"));
      await alert.getByRole("button", { name: L("Coba lagi", "Try again", true) }).click();
      await expect(alert).toContainText(L("Model AI gagal dimuat", "AI model could not"), { timeout: 60_000 });
      await alert.getByRole("button", { name: L("Kembali", "Back", true) }).click();
      // Back on setup; the network is fine again → the exercise works.
      blockModels = false;
      await expect(page.getByRole("heading", { name: L("Latihan hari ini", "Today's exercise") })).toBeVisible();
      await runCameraExercise(page);

      // Permission refused: per-browser steps, and a way back.
      const p2 = await page.context().newPage();
      await p2.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("simulated", "NotAllowedError"); }; });
      await p2.goto("/#/latihan?ex=open_hand");
      await settle(p2);
      await p2.getByRole("button", { name: L("Mulai", "Start", true) }).click();
      const a2 = p2.getByTestId("stage").getByRole("alert");
      await expect(a2).toContainText(L("Izin kamera ditolak", "Camera permission was denied"));
      await expect(a2).toContainText(L("Cara mengizinkan kamera", "How to allow the camera"));
      await a2.getByRole("button", { name: L("Kembali", "Back", true) }).click();
      await expect(p2.getByRole("heading", { name: L("Latihan hari ini", "Today's exercise") })).toBeVisible();
      expect(realErrors(errors)).toEqual([]);
      await ctx.close();
    });
  });
}
