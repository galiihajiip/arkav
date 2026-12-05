import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CLIENT_ERROR_CODES } from "@regain/api-client";
import { describe, expect, it } from "vitest";
import { dictionaries } from "@regain/i18n";

// Every error code the API can return (from the committed OpenAPI snapshot) and every client-side code must have a
// plain-language message in both languages: no silent or untranslated failure reaches an elderly user.
const openapi = JSON.parse(readFileSync(resolve(process.cwd(), "../api/openapi.json"), "utf8"));
const serverCodes: string[] = openapi.components.schemas.ErrorCode.enum;

describe("error messages", () => {
  it.each([...serverCodes, ...CLIENT_ERROR_CODES])("errors.%s is translated", (code) => {
    expect(dictionaries.id).toHaveProperty(`errors.${code}`);
    expect(dictionaries.en).toHaveProperty(`errors.${code}`);
  });
});
