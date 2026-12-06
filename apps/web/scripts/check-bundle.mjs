// Bundle-size budget (Block 16). Run after `vite build`: fails when the first-load JavaScript or any lazy chunk grows
// past its budget (gzip sizes, what a phone downloads). Raise a budget only with a reason in the commit message.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = join(import.meta.dirname, "..", "dist");
const KB = 1024;
const BUDGET = {
  entryGzip: 215 * KB,          // index-*.js: React, both dictionaries, shell, Home, Emergency, Settings (2026-12: 203 KB)
  chunkGzip: 130 * KB,          // any lazily loaded screen or library chunk
  totalJs: 2700 * KB,           // all JavaScript on disk (precached for offline use), uncompressed
  css: 16 * KB,                 // gzip
};

const assets = readdirSync(join(DIST, "assets")).map((f) => {
  const p = join(DIST, "assets", f), buf = readFileSync(p);
  return { f, size: statSync(p).size, gz: gzipSync(buf, { level: 9 }).length };
});
const js = assets.filter((a) => a.f.endsWith(".js"));
const entry = js.find((a) => /^index-.*\.js$/.test(a.f));
const workers = /^(worker|transformers|ort|vision_wasm)/; // web-worker bundles load only inside workers
const problems = [];
if (!entry) problems.push("no index-*.js entry chunk");
else if (entry.gz > BUDGET.entryGzip) problems.push(`entry ${entry.f} ${(entry.gz / KB).toFixed(1)} KB gzip > ${BUDGET.entryGzip / KB} KB`);
for (const a of js) {
  if (a === entry || workers.test(a.f)) continue;
  if (a.gz > BUDGET.chunkGzip) problems.push(`chunk ${a.f} ${(a.gz / KB).toFixed(1)} KB gzip > ${BUDGET.chunkGzip / KB} KB`);
}
const total = js.reduce((s, a) => s + a.size, 0);
if (total > BUDGET.totalJs) problems.push(`all JS ${(total / KB).toFixed(0)} KB > ${BUDGET.totalJs / KB} KB`);
for (const a of assets.filter((x) => x.f.endsWith(".css"))) if (a.gz > BUDGET.css) problems.push(`css ${a.f} ${(a.gz / KB).toFixed(1)} KB gzip > ${BUDGET.css / KB} KB`);

const top = [...js].sort((a, b) => b.gz - a.gz).slice(0, 6).map((a) => `${a.f} ${(a.gz / KB).toFixed(1)} KB`).join(", ");
console.log(`entry ${(entry.gz / KB).toFixed(1)} KB gzip · ${js.length} JS chunks · all JS ${(total / KB).toFixed(0)} KB · largest: ${top}`);
if (problems.length) { console.error("bundle budget exceeded:\n  " + problems.join("\n  ")); process.exit(1); }
console.log("bundle budget OK");
