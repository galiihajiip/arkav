// Lighthouse accessibility + best-practices on the running stack (https://localhost), using Playwright's Chromium.
// Bar (05_ACCESSIBILITY_SPEC §8): accessibility ≥ 95 on every screen. Writes docs/ui/lighthouse.json.
// Usage: node scripts/lighthouse.mjs   (needs `make up`)
import { writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const BASE = process.env.REGAIN_BASE_URL ?? "https://localhost";
const ROUTES = ["/#/selamat-datang", "/#/masuk", "/#/daftar", "/#/bantuan", "/#/darurat", "/#/pengaturan", "/#/latihan", "/#/permainan", "/#/wajah", "/#/bicara", "/#/otak", "/#/cermin", "/#/amati", "/#/sehari-hari", "/#/papan", "/#/tangan-lemah", "/#/tes-fungsi", "/#/jurnal", "/#/belajar", "/#/tanya", "/#/galeri"];
const chrome = await chromeLauncher.launch({
  chromePath: chromium.executablePath(),
  chromeFlags: ["--headless=new", "--ignore-certificate-errors", "--no-first-run"],
});
const results = [];
let failed = false;
for (const formFactor of ["mobile", "desktop"]) {
  for (const r of ROUTES) {
    const { lhr } = await lighthouse(`${BASE}${r}`, {
      port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["accessibility", "best-practices"],
      formFactor, screenEmulation: formFactor === "desktop" ? { mobile: false, width: 1366, height: 900, deviceScaleFactor: 1, disabled: false } : undefined,
    });
    const a11y = Math.round(lhr.categories.accessibility.score * 100);
    const bp = Math.round(lhr.categories["best-practices"].score * 100);
    const failedAudits = Object.values(lhr.audits).filter((a) => a.score === 0 && a.scoreDisplayMode === "binary").map((a) => a.id);
    results.push({ route: r, formFactor, accessibility: a11y, bestPractices: bp, failedAudits });
    console.log(`${formFactor.padEnd(7)} ${r.padEnd(22)} a11y ${a11y}  best-practices ${bp}  ${failedAudits.join(", ")}`);
    if (a11y < 95) failed = true;
  }
}
await chrome.kill();
mkdirSync("docs/ui", { recursive: true });
writeFileSync("docs/ui/lighthouse.json", JSON.stringify({ lighthouse: "13.7.0", date: new Date().toISOString().slice(0, 10), base: BASE, results }, null, 1) + "\n");
if (failed) { console.error("accessibility below 95"); process.exit(1); }
