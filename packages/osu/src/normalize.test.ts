import { describe, expect, it } from "vitest";
import { normalizeUser } from "./normalize";
import { ProfileError, parseWidgetProfile } from "./profile";
import { apiUser, sparseApiUser } from "./testing";

const NOW = new Date("2026-12-01T12:00:00Z");

describe("normalizeUser", () => {
  it("maps a full osu! API user", () => {
    const profile = normalizeUser(apiUser(), "osu", NOW);
    expect(profile).toMatchObject({
      v: 1,
      id: 31_415_926,
      username: "Example Player",
      mode: "osu",
      countryCode: "BR",
      avatarUrl: "https://a.ppy.sh/31415926?1735689600.jpeg",
      coverUrl: "https://assets.ppy.sh/user-profile-covers/31415926/cover.jpeg",
      stats: {
        pp: 7342.18,
        globalRank: 15_234,
        countryRank: 612,
        accuracy: 98.4521,
        playCount: 48_211,
        playTime: 3_123_456,
        maxCombo: 2874,
        level: 101,
        levelProgress: 37,
        grades: { ss: 12, ssh: 3, s: 431, sh: 87, a: 902 },
      },
      fetchedAt: "2026-12-01T12:00:00.000Z",
    });
  });

  it("drops missing days from the rank history and keeps the last 90", () => {
    const profile = normalizeUser(apiUser(), "osu", NOW);
    expect(profile.rankHistory).toHaveLength(88);
    expect(profile.rankHistory.every((r) => r > 0)).toBe(true);
  });

  it("keeps the last 12 months of playcounts, oldest first", () => {
    const { monthlyPlaycounts } = normalizeUser(apiUser(), "osu", NOW);
    expect(monthlyPlaycounts).toHaveLength(12);
    expect(monthlyPlaycounts[0]?.month).toBe("2025-12");
    expect(monthlyPlaycounts.at(-1)?.month).toBe("2026-11");
  });

  it("uses the 0–1 accuracy when the deprecated hit_accuracy is gone", () => {
    const user = apiUser();
    const stats = user.statistics as Record<string, unknown>;
    delete stats.hit_accuracy;
    expect(normalizeUser(user, "osu", NOW).stats.accuracy).toBeCloseTo(98.4521, 6);
  });

  it("falls back to the legacy cover_url", () => {
    const user = apiUser();
    delete user.cover;
    expect(normalizeUser(user, "osu", NOW).coverUrl).toBe(
      "https://assets.ppy.sh/user-profile-covers/31415926/legacy.jpeg",
    );
  });

  it("turns missing data into nulls and empty lists", () => {
    const profile = normalizeUser(sparseApiUser(), "taiko", NOW);
    expect(profile.stats).toEqual({
      pp: null,
      globalRank: null,
      countryRank: null,
      accuracy: null,
      playCount: null,
      playTime: null,
      maxCombo: null,
      level: null,
      levelProgress: null,
      grades: { ssh: 0, ss: 0, sh: 0, s: 0, a: 0 },
    });
    expect(profile.rankHistory).toEqual([]);
    expect(profile.monthlyPlaycounts).toEqual([]);
    expect(profile.coverUrl).toBeNull();
  });

  it("ignores non-https image URLs", () => {
    const user = { ...apiUser(), avatar_url: "http://a.ppy.sh/1", cover: { url: "javascript:x" } };
    const profile = normalizeUser(user, "osu", NOW);
    expect(profile.avatarUrl).toBeNull();
    expect(profile.coverUrl).toBe("https://assets.ppy.sh/user-profile-covers/31415926/legacy.jpeg");
  });

  it("rejects responses without a user", () => {
    expect(() => normalizeUser(null, "osu")).toThrow(ProfileError);
    expect(() => normalizeUser({ id: 1 }, "osu")).toThrow(ProfileError);
    expect(() => normalizeUser({ username: "x" }, "osu")).toThrow(ProfileError);
  });
});

describe("parseWidgetProfile", () => {
  it("round-trips a normalized profile through JSON", () => {
    const profile = normalizeUser(apiUser(), "mania", NOW);
    expect(parseWidgetProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
  });

  it("tolerates bad optional values", () => {
    const profile = parseWidgetProfile({
      v: 1,
      id: 5,
      username: "x",
      mode: "fruits",
      avatarUrl: "file:///etc/passwd",
      stats: { pp: "lots", grades: { ss: "many" } },
      rankHistory: [5, -1, "3", null, 2],
      monthlyPlaycounts: [{ month: "2026-01", count: 4 }, "junk"],
    });
    expect(profile.avatarUrl).toBeNull();
    expect(profile.stats.pp).toBeNull();
    expect(profile.stats.grades.ss).toBe(0);
    expect(profile.rankHistory).toEqual([5, 2]);
    expect(profile.monthlyPlaycounts).toEqual([{ month: "2026-01", count: 4 }]);
  });

  it.each([
    [null],
    [{ v: 2, id: 1, username: "x", mode: "osu" }],
    [{ v: 1, username: "x", mode: "osu" }],
    [{ v: 1, id: 1, username: "", mode: "osu" }],
    [{ v: 1, id: 1, username: "x", mode: "catch" }],
  ])("rejects %j", (raw) => {
    expect(() => parseWidgetProfile(raw)).toThrow(ProfileError);
  });
});
