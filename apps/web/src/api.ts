import { ApiError, api, unwrap } from "@regain/api-client";

export { ApiError, api, unwrap };
export type HelloOut = { message_key: string; total_pings: number; version: string };

/** End-to-end wiring check (PWA → API → PostgreSQL). Throws ApiError with an i18n `messageKey` on any failure. */
export async function hello(signal?: AbortSignal): Promise<HelloOut> {
  return unwrap(await api.POST("/api/v1/hello", { body: { source: "web" }, signal }));
}
