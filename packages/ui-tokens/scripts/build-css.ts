import { mkdirSync, writeFileSync } from "node:fs";
import { renderCss } from "../src/css.ts";

const out = new URL("../css/tokens.css", import.meta.url);
mkdirSync(new URL("../css/", import.meta.url), { recursive: true });
writeFileSync(out, renderCss());
console.log(`wrote ${out.pathname}`);
