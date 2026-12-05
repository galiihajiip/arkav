/**
 * Typed client for the REGAIN API. `schema.d.ts` is generated from apps/api/openapi.json (`make api-client`); never
 * edit it by hand. Every failure becomes an ApiError whose `messageKey` is an i18n key (`errors.<code>`) the UI shows in
 * the user's language — including client-side failures (offline, timeout) that never reached the server.
 */
import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./schema";

export type { components, paths };
export type Schemas = components["schemas"];
export type ServerErrorCode = Schemas["ErrorCode"];
/** Codes produced in the browser when the server could not be reached or answered with something unexpected. */
export type ClientErrorCode = "network_error" | "timeout" | "unexpected_response";
export type ErrorCode = ServerErrorCode | ClientErrorCode;
export const CLIENT_ERROR_CODES: readonly ClientErrorCode[] = ["network_error", "timeout", "unexpected_response"];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly details: Schemas["ErrorDetail"][] = [],
    readonly requestId: string | null = null,
  ) {
    super(`${status} ${code}`);
    this.name = "ApiError";
  }
  get messageKey(): string {
    return `errors.${this.code}`;
  }
  /** Worth retrying later (offline sync queue): network trouble, rate limit, server/queue unavailable. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

function isErrorBody(x: unknown): x is Schemas["ErrorBody"] {
  return typeof x === "object" && x !== null && "error" in x && typeof (x as { error: unknown }).error === "object";
}

export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    const e = body.error;
    return new ApiError(status, e.code, e.details ?? [], e.request_id ?? null);
  }
  return new ApiError(status, "unexpected_response");
}

export interface ApiOptions {
  baseUrl?: string;
  /** Per-request timeout in ms (elderly users on slow mobile networks: be generous). */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export type RegainClient = Client<paths>;

export function createApi(opts: ApiOptions = {}): RegainClient {
  const baseFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const guardedFetch: typeof fetch = async (input, init) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new DOMException("timeout", "TimeoutError")), timeoutMs);
    const req = input instanceof Request ? input : new Request(input, init);
    const outer = req.signal;
    if (outer) outer.addEventListener("abort", () => ctrl.abort(outer.reason), { once: true });
    try {
      return await baseFetch(new Request(req, { signal: ctrl.signal }));
    } catch (e) {
      if (ctrl.signal.aborted && (ctrl.signal.reason as DOMException | undefined)?.name === "TimeoutError") {
        throw new ApiError(0, "timeout");
      }
      if (e instanceof DOMException && e.name === "AbortError") throw e; // caller cancelled
      throw new ApiError(0, "network_error");
    } finally {
      clearTimeout(timer);
    }
  };
  return createClient<paths>({ baseUrl: opts.baseUrl ?? "", credentials: "include", fetch: guardedFetch });
}

/** Turn an openapi-fetch result into data or a thrown ApiError. */
export function unwrap<T>(res: { data?: T; error?: unknown; response: Response }): T {
  if (res.error !== undefined || !res.response.ok) throw toApiError(res.response.status, res.error);
  return res.data as T;
}

export const api = createApi();
