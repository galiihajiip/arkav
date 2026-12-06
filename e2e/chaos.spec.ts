/**
 * Resilience (Block 16): the API dies in the middle of a session, a very slow network, device storage full, a screen
 * that crashes on bad data, and client errors reaching the API logs. The app must never show a white page, never lose
 * practice, and always keep Emergency one tap away.
 */
import { execFileSync } from "node:child_process";
import { expect, test } from "./test";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";
import { L, postCheckFine, runCameraExercise, sessions } from "./flows";

test("the API goes down mid-session: the result waits on the device and is delivered when it is back", async ({ page }) => {
  test.setTimeout(240_000);
  const { user } = await registerViaApi(page.request, "patient", "Chaos API E2E");
  await markOnboarded(page.request, user.id);
  await page.goto("/#/latihan?ex=open_hand&side=right&autocal=1");
  // The page and the AI are loaded; then the server stops answering (502 from the proxy) for the whole session.
  let down = false;
  await page.route("**/api/**", (r) => (down ? r.fulfill({ status: 502, body: "Bad Gateway" }) : r.continue()));
  await expect(page.getByRole("heading", { name: L("Latihan hari ini", "Today's exercise") })).toBeVisible();
  down = true;
  await runCameraExercise(page);
  await postCheckFine(page); // answers are kept on the device too
  await page.getByRole("button", { name: L("Ke beranda", "Go to home", true) }).click();
  await expect(page.getByText(L("latihan menunggu dikirim", "waiting to be sent"))).toBeVisible();
  await expect(page.locator("header a[href='#/darurat']")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: L("Kirim sekarang", "Send now", true) }).click();
  await expect.poll(async () => (await sessions(page, user.id)).length, { timeout: 30_000 }).toBe(1);
  await expect(page.getByText(L("latihan menunggu dikirim", "waiting to be sent"))).toBeHidden({ timeout: 15_000 });
});

test("a very slow network: screens show a loading state, then content; no errors", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  const { user } = await registerViaApi(page.request, "patient", "Chaos Lambat E2E");
  await markOnboarded(page.request, user.id);
  await page.route("**/api/**", async (r) => { await new Promise((res) => setTimeout(res, 2500)); await r.continue(); });
  await page.goto("/#/");
  await expect(page.getByRole("status").filter({ hasText: L("Sedang memuat", "Loading") }).first()).toBeVisible();
  await expect(page.getByTestId("plan-item").first()).toBeVisible({ timeout: 60_000 });
  await page.goto("/#/progres");
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.getByTestId("error-boundary")).toHaveCount(0);
  expect(errors).toEqual([]);
  void user;
});

test("storage full: a plain banner, nothing crashes", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Chaos Penuh E2E");
  await markOnboarded(page.request, user.id);
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a: Parameters<typeof put>) {
      if (this.name === "outbox") throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return put.apply(this, a);
    };
  });
  await page.goto("/#/jurnal");
  await page.getByRole("radio", { name: /^Biasa/ }).first().click();
  await page.getByRole("button", { name: L("Simpan", "Save", true) }).click();
  await expect(page.getByText(L("Ruang penyimpanan penuh", "Storage is full"))).toBeVisible();
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator("header a[href='#/darurat']")).toBeVisible();
});

test("a screen that crashes on bad data shows the boundary, reports it, and the app keeps working", async ({ page }) => {
  const { user } = await registerViaApi(page.request, "patient", "Chaos Rusak E2E");
  await markOnboarded(page.request, user.id);
  // Screens that load data are expected to cope with odd responses (Progress falls back to the device history); the
  // session page trusts the server's shape, so a broken response makes it crash: the boundary must catch it.
  const sid = "00000000-0000-4000-8000-000000000000";
  await page.route(`**/api/v1/sessions/${sid}*`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ broken: true }) }));
  const report = page.waitForRequest((r) => r.url().endsWith("/api/v1/client-errors") && r.method() === "POST");
  await page.goto(`/#/sesi/${sid}`);
  await expect(page.getByTestId("error-boundary")).toBeVisible();
  await expect(page.getByTestId("error-boundary").getByRole("link", { name: L("Darurat", "Emergency", true) })).toHaveAttribute("href", "#/darurat");
  const body = (await report).postDataJSON();
  expect(body).toMatchObject({ kind: "boundary", route: "/sesi/:id" });
  expect(JSON.stringify(body)).not.toContain(sid);
  expect(JSON.stringify(body)).not.toContain(user.id);
  // Navigation still works: another screen renders normally.
  await page.getByRole("link", { name: L("Ke beranda", "Go to home", true) }).click();
  await expect(page.getByTestId("plan-item").first()).toBeVisible();
});

test("client errors reach the API logs", async ({ page }) => {
  await page.goto("/#/bantuan");
  const marker = `chaos-telemetry-${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  const req = page.waitForRequest((r) => r.url().endsWith("/api/v1/client-errors"));
  await page.evaluate((m) => { setTimeout(() => { throw new Error(m); }, 0); }, marker);
  expect((await req).postDataJSON()).toMatchObject({ kind: "error", message: expect.stringContaining(marker), route: "/bantuan" });
  let logs = "";
  try {
    await expect.poll(() => {
      logs = execFileSync("docker", ["compose", "logs", "--since", "2m", "api"], { encoding: "utf8" });
      return logs.includes(marker);
    }, { timeout: 15_000 }).toBe(true);
  } catch (e) {
    test.skip(!logs, "docker logs not reachable from the test runner");
    throw e;
  }
  expect(logs).toContain('"event": "client.error"');
});
