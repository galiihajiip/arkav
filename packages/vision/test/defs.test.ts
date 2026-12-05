/**
 * Snapshot of the engine's exercise definitions (test/fixtures/exercises.snapshot.json). It is the single source the
 * API catalog builder reads (apps/api/scripts/build_catalog.py) and the API contract test compares against, so the
 * catalog can never drift from what the app runs. Update with REGAIN_UPDATE_SNAPSHOT=1 after changing exercises.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { EXERCISES } from "../src";

const FILE = new URL("./fixtures/exercises.snapshot.json", import.meta.url);

it("the exercise snapshot matches the engine definitions", () => {
  const now = JSON.stringify(EXERCISES.map((e) => ({ ...e, version: e.version ?? 1 })), null, 1) + "\n";
  if (process.env.REGAIN_UPDATE_SNAPSHOT === "1") writeFileSync(FILE, now);
  expect(readFileSync(FILE, "utf8")).toBe(now);
});
