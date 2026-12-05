// CI check beyond the type checker: same placeholders in both languages, no empty strings, plural pairs complete.
import { en } from "../src/en.ts";
import { id } from "../src/id.ts";

const problems: string[] = [];
const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
for (const k of Object.keys(id) as (keyof typeof id)[]) {
  if (!(k in en)) problems.push(`en missing ${k}`);
  else if (ph(id[k]) !== ph(en[k])) problems.push(`placeholder mismatch in ${k}: id {${ph(id[k])}} en {${ph(en[k])}}`);
  if (!id[k].trim() || !en[k]?.trim()) problems.push(`empty string: ${k}`);
  if (k.endsWith(".one") && !(k.replace(/\.one$/, ".other") in id)) problems.push(`${k} without .other`);
}
for (const k of Object.keys(en)) if (!(k in id)) problems.push(`id missing ${k}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n ok: ${Object.keys(id).length} keys × 2 languages`);
