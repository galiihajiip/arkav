import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SPEECH_TASKS } from "../src";

// Single source for the API catalog (apps/api/scripts/build_catalog.py); REGAIN_UPDATE_SNAPSHOT=1 to refresh.
it("the speech task snapshot matches the definitions", () => {
  const file = new URL("./fixtures/speech_tasks.snapshot.json", import.meta.url);
  const now = JSON.stringify(Object.values(SPEECH_TASKS), null, 1) + "\n";
  if (process.env.REGAIN_UPDATE_SNAPSHOT === "1") writeFileSync(file, now);
  expect(readFileSync(file, "utf8")).toBe(now);
});
