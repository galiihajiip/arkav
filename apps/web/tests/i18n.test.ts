import { beforeEach, describe, expect, it } from "vitest";
import { detectLang, dictionaries, t } from "../src/i18n";

describe("i18n", () => {
  beforeEach(() => localStorage.clear());
  it("has identical keys in id and en", () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.id).sort());
  });
  it("detects Indonesian from browser languages", () => {
    expect(detectLang(["id-ID", "en-US"])).toBe("id");
    expect(detectLang(["en-GB"])).toBe("en");
  });
  it("prefers the saved choice", () => {
    localStorage.setItem("regain.lang", "en");
    expect(detectLang(["id-ID"])).toBe("en");
  });
  it("interpolates variables", () => {
    expect(t("en", "hello.connected", { count: 3 })).toBe("Connected. Total checks: 3.");
  });
});
