/**
 * Two-level cache for profiles: a small in-memory map (per isolate) in front of the Cache API
 * (per Cloudflare location). Entries are kept for 24 hours so a stale copy can be served when
 * osu! fails; they count as fresh for 10 minutes. "User not found" is remembered for 5 minutes.
 *
 * The Cache API may be unavailable (local tests, some deployments); then only memory is used.
 */
import type { GameMode } from "@owb/config";
import { parseWidgetProfile, type WidgetProfile } from "@owb/osu";

export const FRESH_MS = 10 * 60_000;
export const KEEP_MS = 24 * 60 * 60_000;
export const NOT_FOUND_MS = 5 * 60_000;
const MEMORY_ENTRIES = 500;

export interface CacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export type Entry =
  | { readonly kind: "profile"; readonly profile: WidgetProfile; readonly storedAt: number }
  | { readonly kind: "notFound"; readonly storedAt: number };

export class ProfileCache {
  private readonly memory = new Map<string, Entry>();
  /** Loads in progress, so concurrent requests for one user share one osu! call. */
  readonly inflight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly cache: CacheLike | null,
    /** Origin used to build Cache API keys (the Worker's own origin). */
    private readonly origin: string,
    private readonly now: () => number = Date.now,
  ) {}

  static key(user: string, mode: GameMode): string {
    return `${user.toLowerCase()}/${mode}`;
  }

  isFresh(entry: Entry): boolean {
    const age = this.now() - entry.storedAt;
    return entry.kind === "profile" ? age < FRESH_MS : age < NOT_FOUND_MS;
  }

  async get(key: string): Promise<Entry | null> {
    const remembered = this.memory.get(key);
    if (remembered && this.now() - remembered.storedAt < KEEP_MS) return remembered;

    if (!this.cache) return null;
    try {
      const res = await this.cache.match(this.request(key));
      if (!res) return null;
      const storedAt = Number(res.headers.get("X-Stored-At"));
      if (!Number.isFinite(storedAt) || this.now() - storedAt >= KEEP_MS) return null;
      const entry: Entry =
        res.headers.get("X-Entry") === "notFound"
          ? { kind: "notFound", storedAt }
          : { kind: "profile", profile: parseWidgetProfile(await res.json()), storedAt };
      this.remember(key, entry);
      return entry;
    } catch {
      return null; // a broken entry is a miss
    }
  }

  async put(key: string, entry: Entry): Promise<void> {
    this.remember(key, entry);
    if (!this.cache) return;
    const keepFor = entry.kind === "profile" ? KEEP_MS : NOT_FOUND_MS;
    const body = entry.kind === "profile" ? JSON.stringify(entry.profile) : "null";
    try {
      await this.cache.put(
        this.request(key),
        new Response(body, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `max-age=${Math.floor(keepFor / 1000)}`,
            "X-Entry": entry.kind,
            "X-Stored-At": String(entry.storedAt),
          },
        }),
      );
    } catch {
      // Caching is best effort.
    }
  }

  private remember(key: string, entry: Entry): void {
    this.memory.delete(key);
    this.memory.set(key, entry);
    if (this.memory.size > MEMORY_ENTRIES) {
      const oldest = this.memory.keys().next().value;
      if (oldest !== undefined) this.memory.delete(oldest);
    }
  }

  private request(key: string): Request {
    return new Request(`${this.origin}/__cache/v1/users/${encodeURIComponent(key)}`);
  }
}
