/**
 * Request handling: routing, validation, CORS, rate limiting, caching and error mapping.
 *
 *   GET /v1/health
 *   GET /v1/users/{id | @username}?mode=osu|taiko|fruits|mania
 */
import { type GameMode, isGameMode } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import { errorResponse, HttpError, json } from "./http";
import {
  CredentialsRejected,
  type OsuClient,
  UpstreamError,
  UserNotFound,
  type UserRef,
} from "./osu-client";
import { type Entry, ProfileCache } from "./profile-cache";

export const API_VERSION = "1";

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  readonly OSU_CLIENT_ID?: string;
  readonly OSU_CLIENT_SECRET?: string;
  readonly ALLOWED_ORIGINS?: string;
  readonly RATE_LIMITER?: RateLimiter;
}

export interface Deps {
  readonly env: Env;
  /** Null when the Worker has no osu! credentials. */
  readonly client: OsuClient | null;
  readonly cache: ProfileCache;
  readonly now: () => number;
  readonly log: (event: Record<string, unknown>) => void;
}

const MAX_ID = 2_147_483_647;
// osu! usernames: letters, digits, spaces, - _ [ ]; at most 15 characters.
const USERNAME = /^[A-Za-z0-9 _\-[\]]{1,15}$/;

export function parseUserRef(segment: string): UserRef | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (/^\d{1,10}$/.test(decoded)) {
    const id = Number(decoded);
    return id >= 1 && id <= MAX_ID ? { kind: "id", id } : null;
  }
  if (decoded.startsWith("@")) {
    const name = decoded.slice(1);
    return USERNAME.test(name) && name.trim() === name && name.length > 0
      ? { kind: "name", name }
      : null;
  }
  return null;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (!origin || !allowed.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, X-Widget-Version",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function withHeaders(response: Response, headers: Record<string, string>, head: boolean): Response {
  const out = new Response(head ? null : response.body, response);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const cors = corsHeaders(request, deps.env);
  const head = request.method === "HEAD";
  try {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const response = await route(request, deps);
    return withHeaders(response, cors, head);
  } catch (error) {
    return withHeaders(errorResponse(toHttpError(error, deps)), cors, head);
  }
}

async function route(request: Request, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);

  if (request.method !== "GET" && request.method !== "HEAD") {
    throw new HttpError("method_not_allowed", "Only GET is supported.");
  }

  if (parts.length === 2 && parts[0] === "v1" && parts[1] === "health") {
    return json({ ok: true, api: API_VERSION }, { headers: { "Cache-Control": "no-store" } });
  }

  if (parts.length === 3 && parts[0] === "v1" && parts[1] === "users") {
    const user = parseUserRef(parts[2] ?? "");
    if (!user) {
      throw new HttpError(
        "invalid_request",
        "The user must be a numeric osu! id or @ followed by a username.",
      );
    }
    const mode = url.searchParams.get("mode") ?? "osu";
    if (!isGameMode(mode)) {
      throw new HttpError("invalid_request", "mode must be osu, taiko, fruits or mania.");
    }
    await checkRateLimit(request, deps.env);
    return userResponse(await loadUser(user, mode, deps));
  }

  throw new HttpError("not_found", "No such endpoint.");
}

async function checkRateLimit(request: Request, env: Env): Promise<void> {
  if (!env.RATE_LIMITER) return;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.RATE_LIMITER.limit({ key: ip });
  if (!success)
    throw new HttpError("rate_limited", "Too many requests. Try again in a minute.", 429, 60);
}

type Loaded = { profile: WidgetProfile; cache: "HIT" | "MISS" | "STALE" };

function userResponse({ profile, cache }: Loaded): Response {
  return json(profile, {
    headers: { "Cache-Control": "public, max-age=60", "X-Cache": cache },
  });
}

async function loadUser(user: UserRef, mode: GameMode, deps: Deps): Promise<Loaded> {
  const key = ProfileCache.key(user.kind === "id" ? `id:${user.id}` : `name:${user.name}`, mode);
  const cached = await deps.cache.get(key);
  if (cached && deps.cache.isFresh(cached)) return fromEntry(cached, "HIT");

  const { inflight } = deps.cache;
  let pending = inflight.get(key) as Promise<Loaded> | undefined;
  if (!pending) {
    pending = fetchUser(user, mode, key, cached, deps).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}

function fromEntry(entry: Entry, cache: Loaded["cache"]): Loaded {
  if (entry.kind === "notFound") throw new UserNotFound("cached");
  return { profile: entry.profile, cache };
}

async function fetchUser(
  user: UserRef,
  mode: GameMode,
  key: string,
  cached: Entry | null,
  deps: Deps,
): Promise<Loaded> {
  if (!deps.client) throw new HttpError("server_error", "The widget server is not configured.");
  const now = deps.now();
  try {
    const profile = await deps.client.getUser(user, mode);
    const entry: Entry = { kind: "profile", profile, storedAt: now };
    await deps.cache.put(key, entry);
    // A username lookup also fills the id entry the widget will use.
    if (user.kind === "name")
      await deps.cache.put(ProfileCache.key(`id:${profile.id}`, mode), entry);
    return { profile, cache: "MISS" };
  } catch (error) {
    if (error instanceof UserNotFound) {
      await deps.cache.put(key, { kind: "notFound", storedAt: now });
      throw error;
    }
    if (error instanceof UpstreamError && cached?.kind === "profile") {
      deps.log({ event: "serving_stale", key, reason: error.message });
      return { profile: cached.profile, cache: "STALE" };
    }
    throw error;
  }
}

function toHttpError(error: unknown, deps: Deps): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof UserNotFound) {
    return new HttpError(
      "user_not_found",
      "No osu! user with that id or name in this mode. The account may be restricted.",
    );
  }
  if (error instanceof CredentialsRejected) {
    deps.log({ event: "credentials_rejected", message: error.message });
    return new HttpError("server_error", "The widget server is misconfigured.");
  }
  if (error instanceof UpstreamError) {
    deps.log({ event: "upstream_error", status: error.status, message: error.message });
    return error.status === 429
      ? new HttpError(
          "upstream_error",
          "osu! is busy. Try again later.",
          503,
          error.retryAfter ?? 60,
        )
      : new HttpError("upstream_error", "osu! is unavailable right now.", 502, 60);
  }
  deps.log({ event: "unexpected_error", message: String(error) });
  return new HttpError("server_error", "Unexpected server error.");
}
