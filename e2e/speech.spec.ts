/**
 * Module M4 (speech) end to end, in Indonesian and English: a full session (sustained vowel, pa-ta-ka, reading aloud,
 * target phrases, picture naming, melody). The sustained vowel goes through the real microphone path (Chromium fake
 * audio device playing a synthetic vowel); the spoken items are macOS-voice recordings replayed through the same audio
 * graph by the page's test hook. Recognition runs in the browser (Whisper, on-device). Results must sync as numbers only.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { SPEECH_AUDIO } from "./global-setup";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";
import { ITEMS } from "./speech-items";

test.skip(!existsSync(join(SPEECH_AUDIO, "done.json")), "speech audio not generated (needs macOS `say` + ffmpeg)");

async function prepare(page: Page, lang: "id" | "en") {
  await page.route("**/e2e-audio/**", (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop()!);
    return route.fulfill({ body: readFileSync(join(SPEECH_AUDIO, name)), contentType: "audio/wav" });
  });
  const map = Object.fromEntries(ITEMS.filter((i) => i.lang === lang).map((i) => [i.key, `/e2e-audio/${lang}_${i.key.replace(":", "__")}.wav`]));
  await page.addInitScript((m) => { (window as unknown as { __REGAIN_AUDIO_MAP__: unknown }).__REGAIN_AUDIO_MAP__ = m; }, map);
}

async function runSession(page: Page, lang: "id" | "en") {
  const T = lang === "id"
    ? { start: "Mulai sesi bicara", record: /^Rekam$/, next: /^(Lanjut|Selesai)$/, done: "Sesi bicara selesai" }
    : { start: "Start a speech session", record: /^Record$/, next: /^(Next|Finish)$/, done: "Speech session finished" };
  await page.getByRole("button", { name: T.start }).click();
  const seen: string[] = [];
  const step = await page.getByText(lang === "id" ? /^Bagian 1 dari \d+$/ : /^Part 1 of \d+$/).textContent();
  const total = Number(step!.match(/(\d+)$/)![1]);
  for (let i = 0; i < total; i++) {
    await expect(page.getByText(lang === "id" ? `Bagian ${i + 1} dari ${total}` : `Part ${i + 1} of ${total}`)).toBeVisible();
    const prompt = page.getByTestId("speech-prompt");
    await expect(prompt).toBeVisible();
    const task = (await prompt.getAttribute("data-task"))!;
    const item = (await prompt.getAttribute("data-item"))!;
    seen.push(`${task}:${item}`);
    await page.waitForTimeout(700); // tremor guard (the same button position was just tapped)
    await page.getByRole("button", { name: T.record }).click();
    await expect(page.getByTestId("countdown")).toBeVisible();
    await expect(page.getByTestId("recording")).toBeVisible({ timeout: 10_000 });
    const result = page.getByTestId("speech-result");
    await expect(result).toBeVisible({ timeout: 90_000 }); // the first recognition also loads the on-device model
    if (task === "speech_read") await expect(page.getByTestId("clear-count")).toBeVisible();
    if (task === "speech_phrase") await expect(page.getByTestId("phrase-score")).toBeVisible();
    if (task === "speech_naming") await expect(page.getByTestId("naming-result")).toBeVisible();
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: T.next }).click();
  }
  await expect(page.getByRole("heading", { name: T.done })).toBeVisible();
  return seen;
}

async function syncedAttempts(page: Page, userId: string) {
  await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${userId}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
  const s = (await (await page.request.get(`/api/v1/patients/${userId}/sessions`)).json()).items[0];
  return (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts as {
    exercise_slug: string; exercise_version: number; framing: string; side: string; summary: Record<string, unknown>;
    reps: { features: Record<string, number> }[];
  }[];
}

for (const lang of ["id", "en"] as const) {
  test(`full speech session in ${lang === "id" ? "Indonesian" : "English"}: every task, on-device recognition, numbers synced`, async ({ page }) => {
    test.setTimeout(600_000);
    const errors = collectErrors(page);
    const { user } = await registerViaApi(page.request, "patient", `Pak Bicara ${lang}`);
    await markOnboarded(page.request, user.id);
    await prepare(page, lang);
    await page.goto("/#/bicara");
    if (lang === "en") await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText(lang === "id" ? /Rekaman suara tetap di perangkat ini/ : /Voice recordings stay on this device/)).toBeVisible();
    const seen = await runSession(page, lang);
    expect(seen.map((s) => s.split(":")[0])).toEqual([
      "speech_vowel", "speech_vowel", "speech_pataka", "speech_pataka", "speech_read", "speech_read", "speech_read",
      "speech_phrase", "speech_phrase", "speech_naming", "speech_naming", "speech_naming", "speech_melody",
    ]);

    const attempts = await syncedAttempts(page, user.id);
    const by = Object.fromEntries(attempts.map((a) => [a.exercise_slug, a]));
    expect(Object.keys(by).sort()).toEqual(["speech_melody", "speech_naming", "speech_pataka", "speech_phrase", "speech_read", "speech_vowel"]);
    for (const a of attempts) expect([a.framing, a.side]).toEqual(["audio", "none"]);
    expect(by.speech_vowel!.exercise_version).toBe(2);
    // The synthetic vowel lasts 3 s at 120 Hz.
    for (const r of by.speech_vowel!.reps) { expect(r.features.mpt).toBeGreaterThan(2.5); expect(r.features.f0_median).toBeCloseTo(120, -1); }
    // "pataka" ×5 = 15 syllables.
    for (const r of by.speech_pataka!.reps) expect(r.features.syllables).toBeGreaterThanOrEqual(10);
    // Reading: recognition ran and found most words of clear synthetic speech.
    const read = by.speech_read!.reps;
    expect(read).toHaveLength(3);
    const clear = read.reduce((s, r) => s + r.features.words_clear!, 0), total = read.reduce((s, r) => s + r.features.words_total!, 0);
    expect(clear / total).toBeGreaterThan(0.5);
    for (const r of by.speech_phrase!.reps) expect(r.features.phrase_score).toBeGreaterThan(0.3);
    expect(by.speech_naming!.reps.filter((r) => r.features.named === 1).length).toBeGreaterThanOrEqual(2);
    expect(by.speech_melody!.reps[0]!.features).toHaveProperty("pitch_match");
    // Numbers and our own item ids only: never what the person said.
    expect(by.speech_read!.summary).toMatchObject({ lang, recognised: true });
    // Summaries hold only the language, our item ids and which of OUR target words were unclear.
    const targetWords = new Set(ITEMS.filter((i) => i.lang === lang).flatMap((i) => i.text.toLowerCase().replace(/[^\p{L}\s-]/gu, " ").split(/[\s-]+/)));
    for (const a of attempts) {
      expect(Object.keys(a.summary).sort()).toEqual(["items", "lang", "recognised", "unclear"]);
      for (const w of a.summary.unclear as string[]) expect(targetWords.has(w)).toBe(true);
    }
    expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
  });
}

test("one task from the menu: retry costs nothing, my recording can be replayed, the real microphone path works", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/#/bicara");
  await page.getByRole("button", { name: /"aaa" panjang/ }).click();
  await expect(page.getByTestId("speech-prompt")).toHaveAttribute("data-task", "speech_vowel");
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /^Rekam$/ }).click();
  // Level meter moves while the (fake) microphone plays the vowel; recording stops by itself after it.
  await expect(page.getByRole("meter", { name: "Kekerasan suara" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("speech-result")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Lama suara/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Dengar rekaman saya" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Ulangi" }).click();
  await expect(page.getByRole("button", { name: /^Rekam$/ })).toBeVisible();
  await expect(page.getByTestId("speech-result")).toBeHidden();
});
