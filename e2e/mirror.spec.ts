/**
 * Module M6 mirror therapy end to end, with a seated avatar (VR-AOT, flipped) raising one arm as the webcam.
 * Checks, for both affected sides: the screen really is a reflection about the seam (pixels on both sides of the seam
 * match), the healthy half is the live selfie view, the seam follows the shoulders, the session runs fullscreen-sized at
 * a usable frame rate, ends with the own turn without the mirror, and syncs numbers only.
 */
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { FAKE_AVATAR_CAMERA } from "./global-setup";
import { collectErrors, markOnboarded, registerViaApi } from "./helpers";

test.skip(!existsSync(FAKE_AVATAR_CAMERA), "avatar camera not built (needs the VR-AOT exemplar videos)");

/** Compare the canvas's two sides of the seam, and the kept half against a selfie drawing of the live video. */
async function mirrorCheck(page: Page, affected: "left" | "right") {
  return page.evaluate((aff) => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid="mirror-canvas"]')!;
    const v = document.querySelector<HTMLVideoElement>(".stage-video")!;
    const seam = Number(c.dataset.seam), dpr = c.width / c.clientWidth, W = c.clientWidth, H = c.clientHeight;
    const g = c.getContext("2d")!;
    const img = g.getImageData(0, 0, c.width, c.height).data;
    // Selfie drawing of the current video frame with the same cover placement.
    const o = document.createElement("canvas");
    o.width = c.width; o.height = c.height;
    const og = o.getContext("2d")!;
    const s = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s;
    og.setTransform(dpr, 0, 0, dpr, 0, 0); og.translate(W, 0); og.scale(-1, 1);
    og.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const sel = og.getImageData(0, 0, o.width, o.height).data;
    const px = (d: Uint8ClampedArray, x: number, y: number) => { const i = (Math.round(y * dpr) * c.width + Math.round(x * dpr)) * 4; return [d[i]!, d[i + 1]!, d[i + 2]!]; };
    const diff = (a: number[], b: number[]) => (Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) + Math.abs(a[2]! - b[2]!)) / 3;
    let sym = 0, keep = 0, refl = 0, n = 0;
    for (let y = H * 0.1; y < H * 0.9; y += H / 40) {
      for (let d = 24; d < Math.min(seam, W - seam) - 4; d += 12) {
        const l = px(img, seam - d, y), r = px(img, seam + d, y);
        sym += diff(l, r);
        const keptX = aff === "left" ? seam + d : seam - d, reflX = aff === "left" ? seam - d : seam + d;
        keep += diff(px(img, keptX, y), px(sel, keptX, y));
        refl += diff(px(img, reflX, y), px(sel, reflX, y));
        n++;
      }
    }
    return { seam: seam / W, sym: sym / n, keep: keep / n, refl: refl / n, phase: c.dataset.phase };
  }, affected);
}

for (const affected of ["left", "right"] as const) {
  test(`mirror therapy, affected ${affected}: true reflection about the body midline, own turn, synced`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    const { user } = await registerViaApi(page.request, "patient", `Pak Cermin ${affected}`);
    await markOnboarded(page.request, user.id);
    await page.goto(`/#/cermin?move=mirror_arm_raise&side=${affected}&quick=1`);
    await expect(page.getByRole("heading", { name: "Terapi cermin" })).toBeVisible();
    await page.getByRole("button", { name: "Mulai terapi cermin" }).click();
    const canvas = page.getByTestId("mirror-canvas");
    await expect(canvas).toHaveAttribute("data-phase", "mirror", { timeout: 30_000 });
    // Let the seam settle on the shoulders, then check the picture.
    await page.waitForTimeout(1500);
    const m = await mirrorCheck(page, affected);
    expect(m.sym).toBeLessThan(6); // the two sides are a mirror image (soft seam band excluded)
    expect(m.keep).toBeLessThan(m.refl); // the healthy half is the live selfie, the other half is not
    expect(m.keep).toBeLessThan(25);
    expect(m.seam).toBeGreaterThan(0.3); expect(m.seam).toBeLessThan(0.7); // on the avatar's midline, not an edge
    const box = await canvas.boundingBox();
    const vp = page.viewportSize()!;
    expect(box!.width * box!.height).toBeGreaterThan(0.9 * vp.width * vp.height); // fills the screen
    await expect.poll(async () => Number(await page.getByTestId("mirror-fps").getAttribute("data-fps")), { timeout: 10_000 }).toBeGreaterThanOrEqual(20);
    // Own turn: the mirror is off (the canvas equals the selfie view on both sides).
    await expect(canvas).toHaveAttribute("data-phase", "own", { timeout: 30_000 });
    await page.waitForTimeout(500);
    const own = await mirrorCheck(page, affected);
    expect(own.refl).toBeLessThan(25);
    await expect(page.getByText(/Giliran Anda/).first()).toBeVisible();
    // Result + the one question.
    await expect(page.getByRole("heading", { name: "Terapi cermin selesai" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("mirror-result")).toBeVisible();
    await page.getByRole("radio", { name: "Nyaman" }).click();
    await expect(page.getByText("Hasil tersimpan dan akan dikirim ke terapis.")).toBeVisible();

    await expect.poll(async () => (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items.length, { timeout: 30_000 }).toBe(1);
    const s = (await (await page.request.get(`/api/v1/patients/${user.id}/sessions`)).json()).items[0];
    const a = (await (await page.request.get(`/api/v1/sessions/${s.id}`)).json()).attempts[0];
    expect([a.exercise_slug, a.side, a.framing]).toEqual(["mirror_arm_raise", affected, "upper_body"]);
    expect(a.summary).toMatchObject({ comfort: "fine", sets_done: 1 });
    expect(a.summary.mirror_fps).toBeGreaterThanOrEqual(15);
    expect(a.reps).toHaveLength(2);
    expect(errors).toEqual([]);
  });
}
