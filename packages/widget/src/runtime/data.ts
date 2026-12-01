/** Loading the profile from the Worker and images from their hosts, with on-device caching. */
import type { GameMode } from "@owb/config";
import { parseWidgetProfile, type WidgetProfile } from "@owb/osu";
import type { ImageLike } from "../platform";
import type { Host } from "./host";

/** An error the Worker reported. `retryable` errors fall back to the cached profile. */
export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
  get retryable(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}

const FRIENDLY: Readonly<Record<string, string>> = {
  user_not_found: "osu! user not found. The account may be restricted, or the id is wrong.",
  invalid_request: "The widget sent an invalid request. Update the script.",
  rate_limited: "Too many requests. The widget will try again later.",
  upstream_error: "osu! is unavailable right now. The widget will try again later.",
  server_error: "The widget server has a problem. The widget will try again later.",
};

function apiError(status: number, body: string): ApiError {
  let code = status >= 500 ? "upstream_error" : "http_error";
  let message = `Server error ${status}.`;
  try {
    const parsed = JSON.parse(body) as { error?: { code?: unknown; message?: unknown } };
    if (typeof parsed.error?.code === "string") code = parsed.error.code;
    if (typeof parsed.error?.message === "string") message = parsed.error.message.slice(0, 160);
  } catch {
    // Not JSON (a proxy or CDN error page): keep the generic message.
  }
  return new ApiError(status, code, FRIENDLY[code] ?? message);
}

export interface ProfileResult {
  readonly profile: WidgetProfile;
  /** True when the network failed and this is the last copy saved on the device. */
  readonly stale: boolean;
}

export function profileCacheName(userId: number, mode: GameMode): string {
  return `profile-${userId}-${mode}.json`;
}

export async function loadProfile(
  host: Host,
  apiBase: string,
  version: string,
  userId: number,
  mode: GameMode,
): Promise<ProfileResult> {
  const cacheName = profileCacheName(userId, mode);
  const url = `${apiBase.replace(/\/+$/, "")}/v1/users/${userId}?mode=${mode}`;
  try {
    const res = await host.fetchText(url, {
      Accept: "application/json",
      "X-Widget-Version": version,
    });
    if (res.status >= 400) throw apiError(res.status, res.body);
    const profile = parseWidgetProfile(JSON.parse(res.body));
    host.files.writeText(cacheName, JSON.stringify(profile));
    return { profile, stale: false };
  } catch (error) {
    if (error instanceof ApiError && !error.retryable) throw error;
    const cached = host.files.readText(cacheName);
    if (cached !== null) {
      try {
        host.log(`Using cached profile: ${String(error)}`);
        return { profile: parseWidgetProfile(JSON.parse(cached)), stale: true };
      } catch {
        // Corrupt cache: report the original error.
      }
    }
    throw error;
  }
}

/** djb2, as 8 hex digits: a short, stable file name for a URL. */
export function hashKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/**
 * Downloads an image only when its URL changed since the last run (osu! avatar URLs change when
 * the avatar does). If the download fails, the last saved copy is used.
 */
export async function loadImage(
  host: Host,
  key: string,
  url: string | null,
): Promise<ImageLike | null> {
  if (!url) return null;
  const urlFile = `${key}.url`;
  const imageFile = `${key}.png`;
  const saved = host.files.readImage(imageFile);
  if (saved && host.files.readText(urlFile) === url) return saved;
  try {
    const image = await host.fetchImage(url);
    host.files.writeImage(imageFile, image);
    host.files.writeText(urlFile, url);
    return image;
  } catch (error) {
    host.log(`Image ${url}: ${String(error)}`);
    return saved;
  }
}
