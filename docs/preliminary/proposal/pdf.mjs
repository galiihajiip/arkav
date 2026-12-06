import { createRequire } from "node:module";
import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(here, "../../../package.json"));
const { chromium } = require("@playwright/test");
const b = await chromium.launch(); const p = await b.newPage();
await p.goto("file://" + path.join(here, "proposal.html")); await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: path.join(here, process.argv[2] || "REGAIN_Proposal_DRAFT.pdf"), preferCSSPageSize: true, printBackground: true });
await b.close();
