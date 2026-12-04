// Fails CI when id/en dictionaries diverge. Replaced by packages/i18n checks in Block 06.
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
const block = (lang) => src.split(`${lang}: {`)[1].split("},")[0];
const keys = (b) => [...b.matchAll(/"([\w.]+)":/g)].map((m) => m[1]).sort();
const id = keys(block("id")), en = keys(block("en"));
const missing = [...id.filter((k) => !en.includes(k)).map((k) => `en missing ${k}`), ...en.filter((k) => !id.includes(k)).map((k) => `id missing ${k}`)];
if (missing.length) { console.error(missing.join("\n")); process.exit(1); }
console.log(`i18n ok: ${id.length} keys`);
