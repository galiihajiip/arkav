// Rasterise the brand SVGs into PNG/ICO with Chromium (Playwright). Run: make brand
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = new URL("..", import.meta.url).pathname;
const PUB = join(ROOT, "apps/web/public");
const svg = (p) => readFileSync(join(PUB, p), "utf8");
const FONT = (() => {
  const base = join(ROOT, "node_modules/.pnpm");
  const dir = readdirSync(base).find((d) => d.startsWith("@fontsource+atkinson-hyperlegible-next"));
  return join(base, dir, "node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-700-normal.woff2");
})();

const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(html, w, h, out, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0;padding:0}html,body{width:${w}px;height:${h}px;overflow:hidden;background:${transparent ? "transparent" : "#fff"}}svg{display:block;width:${w}px;height:${h}px}</style>${html}`);
  await page.screenshot({ path: out, omitBackground: transparent });
}
const icons = join(PUB, "icons");
const sized = (s, n) => s.replace("<svg ", `<svg width="${n}" height="${n}" `);
const icon = svg("icons/icon.svg"), maskable = svg("icons/icon-maskable.svg"), badge = svg("icons/badge.svg");
await shot(icon, 192, 192, join(icons, "icon-192.png"), true);
await shot(icon, 512, 512, join(icons, "icon-512.png"), true);
await shot(maskable, 512, 512, join(icons, "icon-512-maskable.png"));
await shot(maskable, 180, 180, join(icons, "apple-touch-icon.png")); // iOS rounds the corners itself: full-bleed, no alpha
await shot(icon, 48, 48, join(icons, "favicon-48.png"), true);
await shot(icon, 32, 32, join(icons, "favicon-32.png"), true);
await shot(icon, 16, 16, join(icons, "favicon-16.png"), true);
await shot(badge, 96, 96, join(icons, "badge-96.png"), true);
// Wordmark for the PDF report (reportlab embeds PNG): 1000x208, transparent.
mkdirSync(join(ROOT, "apps/api/app/assets"), { recursive: true });
await page.setViewportSize({ width: 1000, height: 208 });
await page.setContent(`<style>*{margin:0}html,body{background:transparent}svg{display:block;width:1000px;height:208px}</style>${svg("brand/regain-wordmark-green.svg")}`);
await page.screenshot({ path: join(ROOT, "apps/api/app/assets/regain-wordmark.png"), omitBackground: true });

// Social card / hero (1200x630): wordmark in the logo's green on the app's cream, with the tagline.
const word = svg("brand/regain-wordmark-green.svg").replace("<svg ", '<svg width="760" ');
const card = (bg, fg, tag, sub) => `<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${readFileSync(FONT).toString("base64")});font-weight:700}
body{display:grid;place-content:center;justify-items:center;gap:34px;background:${bg};font-family:A,system-ui,sans-serif;color:${fg}}
.t{font-size:46px;font-weight:700;letter-spacing:.01em}.s{font-size:30px;opacity:.85;font-weight:700}svg{width:760px!important;height:auto!important}</style>
${word.replace(/fill="#366452"/, `fill="${fg}"`)}<div class="t">${tag}</div><div class="s">${sub}</div>`;
await shot(card("#fbfaf7", "#366452", "Regain what matters.", "Pendamping latihan pemulihan stroke di rumah"), 1200, 630, join(PUB, "brand/og-image.png"));
await shot(card("#000", "#fff", "Regain what matters.", "Pendamping latihan pemulihan stroke di rumah"), 1200, 630, join(PUB, "brand/og-image-dark.png"));
await browser.close();

// favicon.ico (16/32/48) from the PNGs, no extra dependency: ICO container with embedded PNGs.
const pngs = [16, 32, 48].map((n) => readFileSync(join(icons, `favicon-${n}.png`)));
const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
let off = 6 + 16 * pngs.length;
const dirs = pngs.map((b, i) => { const e = Buffer.alloc(16), n = [16, 32, 48][i]; e[0] = n; e[1] = n; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(b.length, 8); e.writeUInt32LE(off, 12); off += b.length; return e; });
writeFileSync(join(PUB, "favicon.ico"), Buffer.concat([head, ...dirs, ...pngs]));
console.log("raster done");
