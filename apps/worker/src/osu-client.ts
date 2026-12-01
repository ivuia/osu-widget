/**
 * osu! API v2 client: client credentials token (scope `public`) and user lookups.
 *
 * The token lives only in this object's memory (one per Worker isolate). It is never stored,
 * logged or returned. It is renewed 5 minutes before it expires, or right away after a 401.
 * Concurrent requests share one token request.
 */
import type { GameMode } from "@owb/config";
import { normalizeUser, type WidgetProfile } from "@owb/osu";

export const OSU_BASE = "https://osu.ppy.sh";
const RENEW_EARLY_MS = 5 * 60_000;
const TIMEOUT_MS = 8_000;

/** The user lookup: a numeric id or a username. */
export type UserRef =
  | { readonly kind: "id"; readonly id: number }
  | { readonly kind: "name"; readonly name: string };

export class UserNotFound extends Error {
  override name = "UserNotFound";
}

/** osu! refused our credentials: the Worker is misconfigured. */
export class CredentialsRejected extends Error {
  override name = "CredentialsRejected";
}

/** osu! is down, slow, rate limiting us or answering with something unexpected. */
export class UpstreamError extends Error {
  override name = "UpstreamError";
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export class OsuClient {
  private token: { value: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly fetchFn: Fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async getUser(user: UserRef, mode: GameMode): Promise<WidgetProfile> {
    const path = user.kind === "id" ? String(user.id) : `@${encodeURIComponent(user.name)}`;
    const url = `${OSU_BASE}/api/v2/users/${path}/${mode}`;

    let res = await this.apiGet(url, await this.accessToken());
    if (res.status === 401) {
      // Token revoked or expired early: get a new one, once.
      this.token = null;
      res = await this.apiGet(url, await this.accessToken());
    }

    if (res.status === 404) throw new UserNotFound(`No ${mode} user ${path}.`);
    if (res.status === 429) {
      throw new UpstreamError("osu! is rate limiting requests.", 429, retryAfterSeconds(res));
    }
    if (!res.ok) throw new UpstreamError(`osu! answered ${res.status}.`, res.status);

    let raw: unknown;
    try {
      raw = await res.json();
    } catch {
      throw new UpstreamError("osu! sent invalid JSON.", res.status);
    }
    try {
      return normalizeUser(raw, mode, new Date(this.now()));
    } catch (error) {
      throw new UpstreamError(`osu! sent an unexpected user: ${String(error)}`, res.status);
    }
  }

  private async apiGet(url: string, token: string): Promise<Response> {
    return this.send(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
  }

  private async send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      throw new UpstreamError(`Can't reach osu!: ${String(error)}`, null);
    }
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.now() < this.token.expiresAt - RENEW_EARLY_MS) return this.token.value;
    this.pending ??= this.requestToken().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async requestToken(): Promise<string> {
    const started = this.now();
    const res = await this.send(`${OSU_BASE}/oauth/token`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        grant_type: "client_credentials",
        scope: "public",
      }).toString(),
    });
    if (res.status === 400 || res.status === 401) {
      throw new CredentialsRejected(`osu! rejected the client credentials (${res.status}).`);
    }
    if (!res.ok) throw new UpstreamError(`osu! token endpoint answered ${res.status}.`, res.status);

    const body = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
    } | null;
    if (typeof body?.access_token !== "string" || typeof body.expires_in !== "number") {
      throw new UpstreamError("osu! sent an invalid token response.", res.status);
    }
    this.token = { value: body.access_token, expiresAt: started + body.expires_in * 1000 };
    return this.token.value;
  }
}

function retryAfterSeconds(res: Response): number | undefined {
  const value = Number(res.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? Math.min(value, 3600) : undefined;
}
