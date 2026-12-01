/** Talking to the Worker from the browser. */
import type { GameMode } from "@owb/config";
import { parseWidgetProfile, type WidgetProfile } from "@owb/osu";

export type LookupErrorCode = "invalid" | "not_found" | "rate_limited" | "unavailable" | "network";

export class LookupError extends Error {
  constructor(
    readonly code: LookupErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const USERNAME = /^[A-Za-z0-9 _\-[\]]{1,15}$/;
const MAX_ID = 2_147_483_647;

/**
 * What the user typed → the Worker's user path segment: `123` for an id, `@name` for a name.
 * Accepts osu! profile links (`https://osu.ppy.sh/users/123` or `/u/name`). Digits are an id
 * unless prefixed with `@` (osu! names can be numeric). Null if it can't be a valid osu! user.
 */
export function userQuery(input: string): string | null {
  const text = input.trim();
  const link = /^(?:https?:\/\/)?osu\.ppy\.sh\/(?:users|u)\/([^/?#]+)/i.exec(text);
  const forceName = !link && text.startsWith("@");
  const value = link ? decodeURIComponent(link[1] ?? "") : text.replace(/^@/, "");
  if (!forceName && /^\d{1,10}$/.test(value)) {
    const id = Number(value);
    return id >= 1 && id <= MAX_ID ? String(id) : null;
  }
  return USERNAME.test(value) && value.trim() === value ? `@${value}` : null;
}

const MESSAGES: Record<LookupErrorCode, string> = {
  invalid: "That isn't a valid osu! username or id.",
  not_found: "No osu! player with that name or id. Restricted accounts can't be shown.",
  rate_limited: "Too many lookups. Wait a minute and try again.",
  unavailable: "osu! or the widget server isn't answering right now. Try again later.",
  network: "Couldn't reach the widget server. Check your connection.",
};

export async function fetchProfile(
  apiBase: string,
  query: string,
  mode: GameMode,
  options: { fetch?: typeof fetch; signal?: AbortSignal } = {},
): Promise<WidgetProfile> {
  const segment = encodeURIComponent(query).replace(/^%40/, "@");
  const url = `${apiBase.replace(/\/+$/, "")}/v1/users/${segment}?mode=${mode}`;
  let res: Response;
  try {
    res = await (options.fetch ?? fetch)(url, {
      headers: { Accept: "application/json" },
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new LookupError("network", MESSAGES.network);
  }
  if (res.ok) {
    try {
      return parseWidgetProfile(await res.json());
    } catch {
      throw new LookupError("unavailable", MESSAGES.unavailable);
    }
  }
  const code: LookupErrorCode =
    res.status === 404
      ? "not_found"
      : res.status === 400
        ? "invalid"
        : res.status === 429
          ? "rate_limited"
          : "unavailable";
  throw new LookupError(code, MESSAGES[code]);
}
