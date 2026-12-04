import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAKE_CAMERA } from "./global-setup";

// Performance matrix (run manually: REGAIN_PERF=1). Measures steady-state FPS and inference time of the live engine.
test.skip(!process.env.REGAIN_PERF || !existsSync(FAKE_CAMERA), "set REGAIN_PERF=1 to run the performance matrix");

for (const delegate of ["GPU", "CPU"] as const) {
  test(`steady-state performance, delegate=${delegate}`, async ({ page }, info) => {
    test.setTimeout(90_000);
    page.on("console", (m) => m.text().startsWith("vision:") && console.log(`[${info.project.name}] ${m.text()}`));
    await page.goto(`/#/latihan?ex=open_hand&side=right&autocal=1&delegate=${delegate}`);
    await page.getByRole("button", { name: /^(Mulai|Start)$/ }).click();
    const hud = page.getByTestId("hud");
    await expect(hud).toHaveAttribute("data-delegate", /GPU|CPU/, { timeout: 60_000 });
    await page.waitForTimeout(15000); // warm-up, including a possible adaptive GPU→CPU switch
    const samples: { fps: number; infer: number }[] = [];
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(1000);
      samples.push({ fps: Number(await hud.getAttribute("data-fps")), infer: Number(await hud.getAttribute("data-infer")) });
    }
    const med = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    const out = { project: info.project.name, requested: delegate, actual: await hud.getAttribute("data-delegate"), fps: med(samples.map((s) => s.fps)), inferMs: med(samples.map((s) => s.infer)) };
    console.log("PERF", JSON.stringify(out));
  });
}
