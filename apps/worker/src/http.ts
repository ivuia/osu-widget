/** JSON responses and the error format shared with the widget and the website. */

export type ErrorCode =
  | "invalid_request"
  | "not_found"
  | "method_not_allowed"
  | "user_not_found"
  | "rate_limited"
  | "upstream_error"
  | "server_error";

const STATUS: Readonly<Record<ErrorCode, number>> = {
  invalid_request: 400,
  not_found: 404,
  method_not_allowed: 405,
  user_not_found: 404,
  rate_limited: 429,
  upstream_error: 502,
  server_error: 500,
};

/** An error that becomes a JSON error response. */
export class HttpError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: number = STATUS[code],
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

const BASE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

export function json(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
) {
  const headers = new Headers(BASE_HEADERS);
  for (const [k, v] of Object.entries(init.headers ?? {})) headers.set(k, v);
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

export function errorResponse(error: HttpError): Response {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (error.retryAfter !== undefined) headers["Retry-After"] = String(error.retryAfter);
  return json(
    { error: { code: error.code, message: error.message } },
    { status: error.status, headers },
  );
}
