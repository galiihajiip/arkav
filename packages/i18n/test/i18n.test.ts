import { describe, expect, it } from "vitest";
import { detectLang, dictionaries, formatters, isKey, speechLang, translate, translateAny } from "../src/index.ts";

describe("i18n", () => {
  it("has identical keys in id and en", () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.id).sort());
  });
  it("detects Indonesian (also Malay and the legacy 'in' tag) and defaults to it", () => {
    expect(detectLang(["id-ID", "en-US"])).toBe("id");
    expect(detectLang(["in-ID"])).toBe("id");
    expect(detectLang(["ms-MY"])).toBe("id");
    expect(detectLang(["en-GB"])).toBe("en");
    expect(detectLang(["fr-FR"])).toBe("en");
    expect(detectLang([])).toBe("id");
    expect(detectLang(["id-ID"], "en")).toBe("en");
  });
  it("interpolates and formats numbers per language", () => {
    expect(translate("en", "hello.connected", { count: 1234 })).toBe("Connected. Total checks: 1,234.");
    expect(translate("id", "hello.connected", { count: 1234 })).toBe("Tersambung. Total pengecekan: 1.234.");
  });
  it("falls back for unknown data-driven keys", () => {
    expect(translateAny("en", "errors.nope", "errors.internal_error")).toBe(dictionaries.en["errors.internal_error"]);
    expect(isKey("errors.timeout")).toBe(true);
  });
  it("maps speech languages", () => {
    expect(speechLang("id")).toBe("id-ID");
    expect(speechLang("en")).toBe("en-US");
  });
  it("formats dates and relative times with Intl", () => {
    const f = formatters("id");
    expect(f.date("2026-12-05T10:00:00+07:00")).toMatch(/Desember 2026/);
    const now = new Date("2026-12-05T10:00:00Z");
    expect(formatters("en").relative(new Date("2026-12-04T10:00:00Z"), now)).toBe("yesterday");
    expect(formatters("id").relative(new Date("2026-12-02T10:00:00Z"), now)).toBe("3 hari yang lalu");
  });
});
