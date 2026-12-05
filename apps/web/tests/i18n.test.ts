import { dictionaries, translate } from "@regain/i18n";
import { describe, expect, it } from "vitest";

describe("web uses the shared dictionaries", () => {
  it("has identical keys in id and en", () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.id).sort());
  });
  it("interpolates variables", () => {
    expect(translate("en", "hello.connected", { count: 3 })).toBe("Connected. Total checks: 3.");
  });
  it("picks plural forms", () => {
    expect(translate("en", "outbox.title", { count: 1 })).toBe("1 practice session waiting to be sent");
    expect(translate("en", "outbox.title", { count: 2 })).toBe("2 practice sessions waiting to be sent");
    expect(translate("id", "outbox.title", { count: 2 })).toBe("2 latihan menunggu dikirim");
  });
});
