import { describe, expect, it } from "vitest";
import { ApiError, createApi, unwrap } from "../src";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("api client", () => {
  it("returns typed data", async () => {
    const api = createApi({ baseUrl: "http://test", fetch: async () => json(200, { status: "ok", version: "0.1.0" }) });
    const health = unwrap(await api.GET("/health"));
    expect(health.status).toBe("ok");
  });

  it("maps the server error body to ApiError with an i18n key", async () => {
    const api = createApi({ baseUrl: "http://test",
      fetch: async () => json(403, { error: { code: "consent_required", message_key: "errors.consent_required",
        details: [], request_id: "r1" } }),
    });
    const res = await api.POST("/api/v1/patients/{patient_id}/sync", {
      params: { path: { patient_id: "00000000-0000-4000-8000-000000000000" } }, body: {},
    });
    const err = (() => { try { unwrap(res); } catch (e) { return e as ApiError; } })();
    expect(err).toBeInstanceOf(ApiError);
    expect(err?.code).toBe("consent_required");
    expect(err?.messageKey).toBe("errors.consent_required");
    expect(err?.requestId).toBe("r1");
    expect(err?.retryable).toBe(false);
  });

  it("turns network failures and timeouts into retryable client errors", async () => {
    const offline = createApi({ baseUrl: "http://test", fetch: async () => { throw new TypeError("Failed to fetch"); } });
    await expect(offline.GET("/health")).rejects.toMatchObject({ code: "network_error", retryable: true });
    const slow = createApi({ baseUrl: "http://test",
      timeoutMs: 20,
      fetch: (req) => new Promise((_, reject) => {
        (req as Request).signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
    });
    await expect(slow.GET("/health")).rejects.toMatchObject({ code: "timeout", messageKey: "errors.timeout" });
  });

  it("treats non-JSON failures as unexpected_response", async () => {
    const api = createApi({ baseUrl: "http://test", fetch: async () => new Response("<html>bad gateway</html>", { status: 502 }) });
    const res = await api.GET("/health");
    expect(() => unwrap(res)).toThrowError(expect.objectContaining({ code: "unexpected_response", retryable: true }));
  });
});
