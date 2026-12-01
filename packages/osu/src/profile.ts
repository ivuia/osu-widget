/**
 * The profile the widget draws: the contract between the Worker (which produces it from the osu!
 * API) and the widget runtime (which parses it). Only what the layouts use, already trimmed.
 */
import { type GameMode, isGameMode } from "@owb/config";

export const PROFILE_VERSION = 1;

/** How much history the Worker sends. The layouts draw the last 45 days and 12 months. */
export const RANK_HISTORY_LENGTH = 90;
export const MONTHLY_PLAYCOUNT_LENGTH = 12;

export interface GradeCounts {
  readonly ssh: number;
  readonly ss: number;
  readonly sh: number;
  readonly s: number;
  readonly a: number;
}

export interface ProfileStats {
  readonly pp: number | null;
  readonly globalRank: number | null;
  readonly countryRank: number | null;
  /** Percent, 0–100. */
  readonly accuracy: number | null;
  readonly playCount: number | null;
  /** Seconds. */
  readonly playTime: number | null;
  readonly maxCombo: number | null;
  readonly level: number | null;
  /** Percent towards the next level, 0–100. */
  readonly levelProgress: number | null;
  readonly grades: GradeCounts;
}

export interface MonthlyPlaycount {
  /** `YYYY-MM`. */
  readonly month: string;
  readonly count: number;
}

export interface WidgetProfile {
  readonly v: typeof PROFILE_VERSION;
  readonly id: number;
  readonly username: string;
  readonly mode: GameMode;
  readonly countryCode: string | null;
  readonly avatarUrl: string | null;
  readonly coverUrl: string | null;
  readonly stats: ProfileStats;
  /** Positive global ranks, oldest first. */
  readonly rankHistory: readonly number[];
  /** Oldest first. */
  readonly monthlyPlaycounts: readonly MonthlyPlaycount[];
  /** ISO 8601 time the Worker fetched it from osu!. */
  readonly fetchedAt: string;
}

// ---- tolerant readers, shared with the normalizer ----------------------------------------

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function httpsUrl(value: unknown): string | null {
  const s = str(value);
  return s?.startsWith("https://") ? s : null;
}

export function grades(value: unknown): GradeCounts {
  const g = isRecord(value) ? value : {};
  return {
    ssh: num(g.ssh) ?? 0,
    ss: num(g.ss) ?? 0,
    sh: num(g.sh) ?? 0,
    s: num(g.s) ?? 0,
    a: num(g.a) ?? 0,
  };
}

export class ProfileError extends Error {
  override name = "ProfileError";
}

/**
 * Reads a profile sent by the Worker (or a cached copy). Missing or malformed optional values
 * become null or empty; a missing id, username or mode is an error.
 */
export function parseWidgetProfile(raw: unknown): WidgetProfile {
  if (!isRecord(raw)) throw new ProfileError("Profile is not an object.");
  if (raw.v !== PROFILE_VERSION) throw new ProfileError("Unsupported profile version.");
  const id = num(raw.id);
  const username = str(raw.username);
  if (id === null || username === null) throw new ProfileError("Profile has no user.");
  if (!isGameMode(raw.mode)) throw new ProfileError("Profile has no game mode.");

  const s = isRecord(raw.stats) ? raw.stats : {};
  return {
    v: PROFILE_VERSION,
    id,
    username,
    mode: raw.mode,
    countryCode: str(raw.countryCode),
    avatarUrl: httpsUrl(raw.avatarUrl),
    coverUrl: httpsUrl(raw.coverUrl),
    stats: {
      pp: num(s.pp),
      globalRank: num(s.globalRank),
      countryRank: num(s.countryRank),
      accuracy: num(s.accuracy),
      playCount: num(s.playCount),
      playTime: num(s.playTime),
      maxCombo: num(s.maxCombo),
      level: num(s.level),
      levelProgress: num(s.levelProgress),
      grades: grades(s.grades),
    },
    rankHistory: Array.isArray(raw.rankHistory)
      ? raw.rankHistory.filter((n): n is number => num(n) !== null && n > 0)
      : [],
    monthlyPlaycounts: Array.isArray(raw.monthlyPlaycounts)
      ? raw.monthlyPlaycounts.filter(isRecord).map((m) => ({
          month: str(m.month) ?? "",
          count: num(m.count) ?? 0,
        }))
      : [],
    fetchedAt: str(raw.fetchedAt) ?? "",
  };
}
