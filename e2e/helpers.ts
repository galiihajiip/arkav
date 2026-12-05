import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const PASSWORD = "e2e passphrase 2026";
export const THEMES = ["light", "dark", "contrast"] as const;
export const TEXT = { smallest: 0.9, largest: 1.6 } as const;

/** Apply preferences now: write them where the app keeps them, then reload so the app boots with them. */
export async function applyPrefs(page: Page, prefs: Record<string, unknown>, route = "/") {
  if (page.url() === "about:blank") await page.goto(route);
  await page.waitForLoadState("load");
  await page.evaluate((p) => {
    const cur = JSON.parse(localStorage.getItem("regain.prefs") ?? "{}");
    localStorage.setItem("regain.prefs", JSON.stringify({ ...cur, ...p }));
  }, prefs);
  // WebKit can cancel a reload that races a just-finished navigation ("canceled by policy check"): retry once.
  await page.reload().catch(async () => { await page.waitForTimeout(300); await page.reload(); });
}

/** Set preferences before the app boots (same storage the app uses). Applies on the next full load only. */
export async function setPrefs(page: Page, prefs: Record<string, unknown>) {
  await page.addInitScript((p) => {
    const cur = JSON.parse(localStorage.getItem("regain.prefs") ?? "{}");
    localStorage.setItem("regain.prefs", JSON.stringify({ ...cur, ...p }));
  }, prefs);
}

export async function expectNoSeriousA11y(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label} → ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} [${n.failureSummary?.split("\n").slice(1, 2).join("").trim()}]`).join(" | ")}`)).toEqual([]);
}

export async function horizontalOverflow(page: Page): Promise<number> {
  // The page itself and the scrolling content area (app shell) must both fit the width.
  return page.evaluate(() => Math.max(...[document.documentElement, document.querySelector(".main")]
    .filter((e): e is Element => e !== null).map((e) => e.scrollWidth - e.clientWidth)));
}

/** Create an account through the API using the page's cookie jar (so the page is signed in). */
export async function registerViaApi(request: APIRequestContext, role: "patient" | "caregiver" | "therapist", name = "E2E") {
  const email = `e2e-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const r = await request.post("/api/v1/auth/register", {
    data: { role, display_name: name, email, password: PASSWORD }, headers: { origin: "https://localhost" },
  });
  expect(r.status(), await r.text()).toBe(201);
  return { email, user: (await r.json()).user as { id: string } };
}

export async function markOnboarded(request: APIRequestContext, id: string, consent = true) {
  const h = { origin: "https://localhost" };
  expect((await request.patch(`/api/v1/patients/${id}/profile`, { data: { affected_side: "right", extra: { onboarded: true } }, headers: h })).ok()).toBeTruthy();
  if (consent) expect((await request.post(`/api/v1/patients/${id}/consents`, { data: { kind: "cloud_sync", granted: true }, headers: h })).ok()).toBeTruthy();
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  // MediaPipe's WASM prints informational lines (e.g. "INFO: Created TensorFlow Lite XNNPACK delegate") to stderr.
  page.on("console", (m) => { if (m.type() === "error" && !/^(INFO|W\d{4}|I\d{4}):?/.test(m.text())) errors.push(`console: ${m.text()}`); });
  return errors;
}

/** Interface labels and buttons that are cut off or pushed off-screen (the shell hides overflow, so check directly). */
export async function clippedControls(page: Page): Promise<string[]> {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>("header a, header button, nav a, main button, main a.btn, .nav-item span, .topbar-btn span")]
    .filter((e) => e.offsetParent !== null)
    .filter((e) => { const r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 || r.left < -1 || e.scrollWidth > e.clientWidth + 2; })
    .map((e) => `${e.tagName}.${e.className}: "${e.innerText.slice(0, 24)}" (${Math.round(e.getBoundingClientRect().right)}/${window.innerWidth}, ${e.scrollWidth}>${e.clientWidth})`));
}

/**
 * Get past the framing assistant: it continues by itself once the hand has been in view for 1.5 s; if it has not after
 * 15 s (slow CI machine, odd framing) the test taps "I am ready", like a person would. Never waits on a vanished button.
 */
export async function passFraming(page: Page) {
  const calibrating = page.getByText(/Lakukan gerakan beberapa kali|Do the movement a few times|Posisi awal|Starting position|Sekarang gerakkan|Now move as far/);
  const counting = page.getByTestId("rep-count");
  const ready = page.getByRole("button", { name: /Saya sudah siap|I am ready/ });
  const t0 = Date.now();
  await expect.poll(async () => {
    if (await calibrating.first().isVisible() || await counting.isVisible()) return "past";
    if (Date.now() - t0 > 15_000 && await ready.isVisible()) { await ready.click({ timeout: 2_000 }).catch(() => undefined); }
    return "framing";
  }, { timeout: 90_000, intervals: [250] }).toBe("past");
}
