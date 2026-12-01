/**
 * Test fixtures shaped like osu! API v2 `GET /users/{user}/{mode}` responses.
 * The player is fictional. Only imported by tests (`@owb/osu/testing`).
 */

/** A deterministic 90-day rank history that improves over time, with two days missing (0). */
function rankHistory(): number[] {
  return Array.from({ length: 90 }, (_, day) =>
    day === 10 || day === 11 ? 0 : 21_000 - day * 61 + ((day * 7919) % 400),
  );
}

function monthlyPlaycounts(): { start_date: string; count: number }[] {
  return Array.from({ length: 20 }, (_, i) => {
    const year = 2025 + Math.floor((i + 3) / 12);
    const month = ((i + 3) % 12) + 1;
    return {
      start_date: `${year}-${String(month).padStart(2, "0")}-01`,
      count: 300 + ((i * 2654435761) % 1400),
    };
  });
}

export function apiUser(): Record<string, unknown> {
  return {
    id: 31_415_926,
    username: "Example Player",
    country_code: "BR",
    avatar_url: "https://a.ppy.sh/31415926?1735689600.jpeg",
    cover_url: "https://assets.ppy.sh/user-profile-covers/31415926/legacy.jpeg",
    cover: { url: "https://assets.ppy.sh/user-profile-covers/31415926/cover.jpeg" },
    is_restricted: false,
    statistics: {
      pp: 7342.18,
      global_rank: 15_234,
      country_rank: 612,
      hit_accuracy: 98.4521,
      accuracy: 0.984521,
      play_count: 48_211,
      play_time: 3_123_456,
      maximum_combo: 2874,
      level: { current: 101, progress: 37 },
      grade_counts: { ss: 12, ssh: 3, s: 431, sh: 87, a: 902 },
    },
    rank_history: { mode: "osu", data: rankHistory() },
    monthly_playcounts: monthlyPlaycounts(),
  };
}

/** A player with almost nothing: no statistics, no history. */
export function sparseApiUser(): Record<string, unknown> {
  return {
    id: 27_182_818,
    username: "new_player",
    country_code: "JP",
    avatar_url: "https://a.ppy.sh/27182818?1735689600.png",
  };
}
