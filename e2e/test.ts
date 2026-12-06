/**
 * Shared Playwright `test`: every page starts with today's safety check marked as done
 * (`window.__REGAIN_SAFETY_CHECKED__`), so specs about a module are not about the symptom check.
 * The safety flow itself is tested in safety.spec.ts with the plain `@playwright/test` fixture (no flag).
 */
import { test as base } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => { (window as unknown as { __REGAIN_SAFETY_CHECKED__: boolean }).__REGAIN_SAFETY_CHECKED__ = true; });
    await use(page);
  },
  context: async ({ context }, use) => {
    await context.addInitScript(() => { (window as unknown as { __REGAIN_SAFETY_CHECKED__: boolean }).__REGAIN_SAFETY_CHECKED__ = true; });
    await use(context);
  },
});
export { expect } from "@playwright/test";
export type { Page } from "@playwright/test";
