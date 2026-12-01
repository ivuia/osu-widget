/**
 * osu! API v2 `GET /users/{user}/{mode}` (UserExtended) → WidgetProfile.
 *
 * The API docs mark many of these fields optional or nullable, and `hit_accuracy` deprecated,
 * so every read is defensive. The value transformations match what the 3.1 widget did with the
 * raw response, so layouts render identically.
 */
import type { GameMode } from "@owb/config";
import {
  grades,
  httpsUrl,
  isRecord,
  MONTHLY_PLAYCOUNT_LENGTH,
  num,
  PROFILE_VERSION,
  ProfileError,
  RANK_HISTORY_LENGTH,
  str,
  type WidgetProfile,
} from "./profile";

function accuracyPercent(stats: Record<string, unknown>): number | null {
  // `hit_accuracy` is already a percentage; its replacement `accuracy` is a 0–1 fraction.
  const hit = num(stats.hit_accuracy);
  if (hit !== null) return hit;
  const fraction = num(stats.accuracy);
  return fraction === null ? null : fraction * 100;
}

export function normalizeUser(raw: unknown, mode: GameMode, now: Date = new Date()): WidgetProfile {
  if (!isRecord(raw)) throw new ProfileError("osu! returned something that isn't a user.");
  const id = num(raw.id);
  const username = str(raw.username);
  if (id === null || username === null) throw new ProfileError("osu! returned a user without id.");

  const stats = isRecord(raw.statistics) ? raw.statistics : {};
  const level = isRecord(stats.level) ? stats.level : {};
  const cover = isRecord(raw.cover) ? raw.cover : {};

  const history = isRecord(raw.rank_history) ? raw.rank_history.data : undefined;
  const rankHistory = Array.isArray(history)
    ? history
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
        .slice(-RANK_HISTORY_LENGTH)
    : [];

  const monthly = Array.isArray(raw.monthly_playcounts) ? raw.monthly_playcounts : [];
  const monthlyPlaycounts = monthly.slice(-MONTHLY_PLAYCOUNT_LENGTH).map((entry) => {
    const m = isRecord(entry) ? entry : {};
    return {
      month: (str(m.start_date) ?? "").slice(0, 7),
      count: Number(m.count || 0),
    };
  });

  return {
    v: PROFILE_VERSION,
    id,
    username,
    mode,
    countryCode: str(raw.country_code),
    avatarUrl: httpsUrl(raw.avatar_url),
    coverUrl: httpsUrl(cover.url) ?? httpsUrl(raw.cover_url),
    stats: {
      pp: num(stats.pp),
      globalRank: num(stats.global_rank),
      countryRank: num(stats.country_rank),
      accuracy: accuracyPercent(stats),
      playCount: num(stats.play_count),
      playTime: num(stats.play_time),
      maxCombo: num(stats.maximum_combo),
      level: num(level.current),
      levelProgress: num(level.progress),
      grades: grades(stats.grade_counts),
    },
    rankHistory,
    monthlyPlaycounts,
    fetchedAt: now.toISOString(),
  };
}
