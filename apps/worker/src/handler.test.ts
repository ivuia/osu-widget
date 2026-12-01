import { parseWidgetProfile } from "@owb/osu";
import { apiUser } from "@owb/osu/testing";
import { describe, expect, it } from "vitest";
import { type Deps, handle, parseUserRef, type RateLimiter } from "./handler";
import { OsuClient } from "./osu-client";
import { type CacheLike, FRESH_MS, NOT_FOUND_MS, ProfileCache } from "./profile-cache";

const T0 = Date.UTC(2026, 11, 1, 12);
const ID = 31_415_926;
const SECRET = "test-secret-value";

type OsuReply = (
  url: string,
  init: RequestInit | undefined,
  tokenNo: number,
) => Response | Promise<Response>;

const jsonRes = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** A stand-in for osu!: tokens are tok-1, tok-2…; the fixture user answers by id and name. */
const defaultOsu: OsuReply = (url, init, tokenNo) => {
  if (url.endsWith("/oauth/token"))
    return jsonRes({ access_token: `tok-${tokenNo}`, expires_in: 86_400 });
  const auth = new Headers(init?.headers).get("Authorization");
  if (!auth?.startsWith("Bearer tok-")) return jsonRes({ authentication: "basic" }, 401);
  if (url.includes(`/users/${ID}/`) || url.includes("/users/@Example%20Player/"))
    return jsonRes(apiUser());
  return jsonRes({ error: null }, 404);
};

function fakeCacheApi(): CacheLike & { size: () => number } {
  const store = new Map<string, Response>();
  return {
    size: () => store.size,
    async match(request) {
      return store.get(request.url)?.clone();
    },
    async put(request, response) {
      store.set(request.url, response.clone());
    },
  };
}

function setup(
  options: {
    osu?: OsuReply;
    cacheApi?: CacheLike | null;
    credentials?: boolean;
    limiter?: RateLimiter;
  } = {},
) {
  let now = T0;
  let tokens = 0;
  const calls: string[] = [];
  const bodies: string[] = [];
  const osu = options.osu ?? defaultOsu;
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url.replace("https://osu.ppy.sh", "")}`);
    if (typeof init?.body === "string") bodies.push(init.body);
    if (url.endsWith("/oauth/token")) tokens++;
    return osu(url, init, tokens);
  };
  const logs: Record<string, unknown>[] = [];
  const cacheApi = options.cacheApi === undefined ? fakeCacheApi() : options.cacheApi;
  const deps: Deps = {
    env: {
      OSU_CLIENT_ID: "123",
      OSU_CLIENT_SECRET: SECRET,
      ALLOWED_ORIGINS: "https://site.test, http://localhost:3000",
      RATE_LIMITER: options.limiter,
    },
    client: options.credentials === false ? null : new OsuClient("123", SECRET, fetchFn, () => now),
    cache: new ProfileCache(cacheApi, "https://api.test", () => now),
    now: () => now,
    log: (event) => logs.push(event),
  };
  const get = (path: string, init?: RequestInit) =>
    handle(new Request(`https://api.test${path}`, init), deps);
  return {
    get,
    deps,
    calls,
    bodies,
    logs,
    cacheApi,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const errorOf = async (res: Response) =>
  ((await res.json()) as { error: { code: string; message: string } }).error;

describe("routing and validation", () => {
  it("answers the health check without calling osu!", async () => {
    const t = setup();
    const res = await t.get("/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, api: "1" });
    expect(t.calls).toEqual([]);
  });

  it("rejects unknown paths and methods", async () => {
    const t = setup();
    expect(await errorOf(await t.get("/"))).toMatchObject({ code: "not_found" });
    expect((await t.get("/v1/users")).status).toBe(404);
    const post = await t.get(`/v1/users/${ID}`, { method: "POST" });
    expect(post.status).toBe(405);
    expect(await errorOf(post)).toMatchObject({ code: "method_not_allowed" });
  });

  it.each([
    "0",
    "-1",
    "abc",
    "1.5",
    "2147483648",
    "99999999999",
    "@",
    "@%20name",
    "@name%20",
    "@sixteen_chars_xx",
    "@a%3Cb%3E",
    "@%E0%A4%A",
    "%40",
  ])("rejects the user %s", async (user) => {
    const t = setup();
    const res = await t.get(`/v1/users/${user}`);
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toMatchObject({ code: "invalid_request" });
    expect(t.calls).toEqual([]);
  });

  it("parses ids and usernames", () => {
    expect(parseUserRef("2")).toEqual({ kind: "id", id: 2 });
    expect(parseUserRef("%40Example%20Player")).toEqual({ kind: "name", name: "Example Player" });
    expect(parseUserRef("@[Tag]-x_y")).toEqual({ kind: "name", name: "[Tag]-x_y" });
  });

  it("validates the mode and defaults to osu", async () => {
    const t = setup();
    expect((await t.get(`/v1/users/${ID}?mode=catch`)).status).toBe(400);
    await t.get(`/v1/users/${ID}`);
    expect(t.calls.at(-1)).toBe(`GET /api/v2/users/${ID}/osu`);
  });

  it("sends CORS headers only to allowed origins", async () => {
    const t = setup();
    const allowed = await t.get("/v1/health", { headers: { Origin: "https://site.test" } });
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("https://site.test");
    expect(allowed.headers.get("Vary")).toBe("Origin");

    const other = await t.get("/v1/health", { headers: { Origin: "https://evil.test" } });
    expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull();

    const preflight = await t.get(`/v1/users/${ID}`, {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:3000" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Methods")).toBe("GET, HEAD, OPTIONS");
    expect(t.calls).toEqual([]);
  });

  it("answers HEAD without a body", async () => {
    const t = setup();
    const res = await t.get(`/v1/users/${ID}`, { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });
});

describe("profiles", () => {
  it("returns the normalized profile and never the token", async () => {
    const t = setup();
    const res = await t.get(`/v1/users/${ID}?mode=osu`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(res.headers.get("X-Cache")).toBe("MISS");
    const text = await res.text();
    expect(text).not.toContain("tok-");
    const profile = parseWidgetProfile(JSON.parse(text));
    expect(profile).toMatchObject({ id: ID, username: "Example Player", mode: "osu" });
    expect(profile.fetchedAt).toBe(new Date(T0).toISOString());
    expect(t.calls).toEqual(["POST /oauth/token", `GET /api/v2/users/${ID}/osu`]);
  });

  it("asks for a public-scope client credentials token", async () => {
    const t = setup();
    await t.get(`/v1/users/${ID}`);
    expect(Object.fromEntries(new URLSearchParams(t.bodies[0]))).toEqual({
      client_id: "123",
      client_secret: SECRET,
      grant_type: "client_credentials",
      scope: "public",
    });
  });

  it("looks up usernames and caches them under the id too", async () => {
    const t = setup();
    const byName = await t.get("/v1/users/@Example%20Player?mode=osu");
    expect(byName.status).toBe(200);
    expect(t.calls.at(-1)).toBe("GET /api/v2/users/@Example%20Player/osu");

    const byId = await t.get(`/v1/users/${ID}?mode=osu`);
    expect(byId.headers.get("X-Cache")).toBe("HIT");
    expect(t.calls).toHaveLength(2);
  });

  it("serves from cache for 10 minutes, then refetches with the same token", async () => {
    const t = setup();
    await t.get(`/v1/users/${ID}`);
    t.advance(FRESH_MS - 1);
    expect((await t.get(`/v1/users/${ID}`)).headers.get("X-Cache")).toBe("HIT");
    t.advance(1);
    expect((await t.get(`/v1/users/${ID}`)).headers.get("X-Cache")).toBe("MISS");
    expect(t.calls).toEqual([
      "POST /oauth/token",
      `GET /api/v2/users/${ID}/osu`,
      `GET /api/v2/users/${ID}/osu`,
    ]);
  });

  it("keeps modes apart", async () => {
    const t = setup();
    await t.get(`/v1/users/${ID}?mode=osu`);
    await t.get(`/v1/users/${ID}?mode=mania`);
    expect(t.calls.filter((c) => c.startsWith("GET"))).toHaveLength(2);
  });

  it("reuses the Cache API across isolates", async () => {
    const first = setup();
    await first.get(`/v1/users/${ID}`);
    const second = setup({ cacheApi: first.cacheApi });
    const res = await second.get(`/v1/users/${ID}`);
    expect(res.headers.get("X-Cache")).toBe("HIT");
    expect(second.calls).toEqual([]);
  });

  it("works without the Cache API", async () => {
    const t = setup({ cacheApi: null });
    await t.get(`/v1/users/${ID}`);
    expect((await t.get(`/v1/users/${ID}`)).headers.get("X-Cache")).toBe("HIT");
  });

  it("shares one osu! call between concurrent requests", async () => {
    const t = setup();
    const responses = await Promise.all([1, 2, 3].map(() => t.get(`/v1/users/${ID}`)));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(t.calls).toEqual(["POST /oauth/token", `GET /api/v2/users/${ID}/osu`]);
  });
});

describe("token handling", () => {
  it("renews the token 5 minutes before it expires", async () => {
    const t = setup();
    await t.get(`/v1/users/${ID}?mode=osu`);
    t.advance(86_400_000 - 5 * 60_000);
    await t.get(`/v1/users/${ID}?mode=taiko`);
    expect(t.calls.filter((c) => c === "POST /oauth/token")).toHaveLength(2);
  });

  it("gets a new token once when osu! rejects the current one", async () => {
    const t = setup({
      osu: (url, init, n) =>
        !url.endsWith("/oauth/token") &&
        new Headers(init?.headers).get("Authorization") === "Bearer tok-1"
          ? jsonRes({}, 401)
          : defaultOsu(url, init, n),
    });
    const res = await t.get(`/v1/users/${ID}`);
    expect(res.status).toBe(200);
    expect(t.calls).toEqual([
      "POST /oauth/token",
      `GET /api/v2/users/${ID}/osu`,
      "POST /oauth/token",
      `GET /api/v2/users/${ID}/osu`,
    ]);
  });

  it("reports rejected credentials as a server error without leaking them", async () => {
    const t = setup({
      osu: (url, init, n) =>
        url.endsWith("/oauth/token")
          ? jsonRes({ error: "invalid_client" }, 401)
          : defaultOsu(url, init, n),
    });
    const res = await t.get(`/v1/users/${ID}`);
    expect(res.status).toBe(500);
    expect(await errorOf(res)).toEqual({
      code: "server_error",
      message: "The widget server is misconfigured.",
    });
    expect(t.logs).toContainEqual(expect.objectContaining({ event: "credentials_rejected" }));
    expect(JSON.stringify(t.logs)).not.toContain(SECRET);
  });

  it("reports missing credentials", async () => {
    const t = setup({ credentials: false });
    const res = await t.get(`/v1/users/${ID}`);
    expect(res.status).toBe(500);
    expect((await errorOf(res)).message).toBe("The widget server is not configured.");
  });
});

describe("osu! failures", () => {
  it("returns user_not_found and remembers it for 5 minutes", async () => {
    const t = setup();
    const res = await t.get("/v1/users/42");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await errorOf(res)).toMatchObject({ code: "user_not_found" });

    await t.get("/v1/users/42");
    expect(t.calls.filter((c) => c.includes("/users/42/"))).toHaveLength(1);
    t.advance(NOT_FOUND_MS);
    await t.get("/v1/users/42");
    expect(t.calls.filter((c) => c.includes("/users/42/"))).toHaveLength(2);
  });

  function failingAfterFirst(reply: () => Response | Promise<Response>): OsuReply {
    let users = 0;
    return (url, init, n) => {
      if (url.endsWith("/oauth/token")) return defaultOsu(url, init, n);
      users++;
      return users === 1 ? defaultOsu(url, init, n) : reply();
    };
  }

  it.each([
    ["a 500", () => jsonRes({}, 500)],
    ["invalid JSON", () => new Response("<html>", { status: 200 })],
    ["a network error", () => Promise.reject(new TypeError("fetch failed"))],
    ["a 429", () => jsonRes({}, 429)],
  ])("serves the stale profile after %s", async (_name, reply) => {
    const t = setup({ osu: failingAfterFirst(reply) });
    await t.get(`/v1/users/${ID}`);
    t.advance(FRESH_MS + 1);
    const res = await t.get(`/v1/users/${ID}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cache")).toBe("STALE");
    expect(t.logs).toContainEqual(expect.objectContaining({ event: "serving_stale" }));
  });

  it("returns upstream_error with Retry-After when nothing is cached", async () => {
    const down = setup({
      osu: (url, init, n) =>
        url.endsWith("/oauth/token") ? defaultOsu(url, init, n) : jsonRes({}, 503),
    });
    const res = await down.get(`/v1/users/${ID}`);
    expect(res.status).toBe(502);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await errorOf(res)).toMatchObject({ code: "upstream_error" });

    const limited = setup({
      osu: (url, init, n) =>
        url.endsWith("/oauth/token")
          ? defaultOsu(url, init, n)
          : jsonRes({}, 429, { "Retry-After": "120" }),
    });
    const busy = await limited.get(`/v1/users/${ID}`);
    expect(busy.status).toBe(503);
    expect(busy.headers.get("Retry-After")).toBe("120");
  });
});

describe("rate limiting", () => {
  it("limits per client IP before touching osu!", async () => {
    const keys: string[] = [];
    const t = setup({
      limiter: {
        async limit({ key }) {
          keys.push(key);
          return { success: false };
        },
      },
    });
    const res = await t.get(`/v1/users/${ID}`, { headers: { "CF-Connecting-IP": "203.0.113.7" } });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await errorOf(res)).toMatchObject({ code: "rate_limited" });
    expect(keys).toEqual(["203.0.113.7"]);
    expect(t.calls).toEqual([]);
  });

  it("doesn't limit the health check", async () => {
    const t = setup({ limiter: { limit: async () => ({ success: false }) } });
    expect((await t.get("/v1/health")).status).toBe(200);
  });
});
