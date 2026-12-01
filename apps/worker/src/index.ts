/**
 * Cloudflare Worker entry. Wires the runtime (env, fetch, Cache API) into the handler.
 * Module-level objects live as long as the isolate, so the osu! token and the in-memory cache
 * are reused across requests.
 */
import { type Env, handle } from "./handler";
import { OsuClient } from "./osu-client";
import { type CacheLike, ProfileCache } from "./profile-cache";

// Workers runtime globals not in the standard lib.
declare const caches: { readonly default: CacheLike } | undefined;

let client: OsuClient | null = null;
let clientKey = "";
let cache: ProfileCache | null = null;

function clientFor(env: Env): OsuClient | null {
  const id = env.OSU_CLIENT_ID?.trim();
  const secret = env.OSU_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  const key = `${id}:${secret}`;
  if (!client || clientKey !== key) {
    client = new OsuClient(id, secret, (input, init) => fetch(input, init));
    clientKey = key;
  }
  return client;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    cache ??= new ProfileCache(
      typeof caches === "undefined" ? null : caches.default,
      new URL(request.url).origin,
    );
    return handle(request, {
      env,
      client: clientFor(env),
      cache,
      now: Date.now,
      log: (event) => console.log(JSON.stringify(event)),
    });
  },
};
