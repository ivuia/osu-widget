import { defaultConfig, defaultSlots, type Slots, type WidgetFamily } from "@owb/config";
import { normalizeUser, type WidgetProfile } from "@owb/osu";
import { apiUser, sparseApiUser } from "@owb/osu/testing";
import { describe, expect, it } from "vitest";
import { barGeometry, gradeItems, graphPoints, monthlySeries, rankSeries } from "./charts";
import { aspectFill } from "./components";
import { fmt, fmtAcc, fmtHours, fmtPP, playHours } from "./format";
import { renderWidget } from "./render";
import { getWidgetSize, IPAD_SIZES, layoutFamily, screenClass } from "./sizes";
import { bareText, heroText, metricText, taggedText } from "./stats";
import { calls, nodeOf, recordingPlatform, texts } from "./testing/recorder";

const PROFILE = normalizeUser(apiUser(), "osu");
const SPARSE = normalizeUser(sparseApiUser(), "osu");

describe("format", () => {
  it("formats numbers like 3.1", () => {
    expect(fmt(48211)).toBe("48,211");
    expect(fmtPP(7342.6)).toBe("7,343");
    expect(fmtAcc(98.4521)).toBe("98.45%");
    expect([fmt(null), fmtPP(undefined), fmtAcc(null)]).toEqual(["—", "—", "—"]);
  });

  it("rounds play time to hours and treats 0 as unknown", () => {
    expect(playHours(3_123_456)).toBe(868);
    expect(fmtHours(3_123_456)).toBe("868h");
    expect(fmtHours(0)).toBe("—");
    expect(fmtHours(null)).toBe("—");
  });
});

describe("stats", () => {
  it("formats every stat in every style", () => {
    expect(heroText(PROFILE, "pp")).toEqual({ value: "7,342 pp", caption: "PERFORMANCE" });
    expect(heroText(PROFILE, "countryRank")).toEqual({ value: "#612", caption: "BR RANK" });
    expect(metricText(PROFILE, "maxCombo")).toEqual({ label: "Max combo", value: "2,874" });
    expect(bareText(PROFILE, "countryRank")).toBe("BR #612");
    expect(bareText(PROFILE, "level")).toBe("Lv. 101");
    expect(taggedText(PROFILE, "accuracy")).toBe("ACC 98.45%");
    expect(taggedText(PROFILE, "playTime")).toBe("868h played");
  });

  it("shows dashes for missing stats", () => {
    expect(heroText(SPARSE, "globalRank").value).toBe("#—");
    expect(metricText(SPARSE, "level").value).toBe("—");
    expect(bareText(SPARSE, "pp")).toBe("—pp");
  });
});

describe("sizes", () => {
  it("picks the screen class from the short side", () => {
    expect(screenClass({ width: 1024, height: 1366 })).toBe("large");
    expect(screenClass({ width: 1366, height: 1024 })).toBe("large");
    expect(screenClass({ width: 1180, height: 820 })).toBe("medium");
    expect(screenClass({ width: 800, height: 1280 })).toBe("medium");
    expect(screenClass({ width: 744, height: 1133 })).toBe("compact");
  });

  it("returns the table size unless overridden", () => {
    const screen = { width: 1180, height: 820 };
    expect(getWidgetSize("extraLarge", screen)).toEqual({ w: 691, h: 345 });
    expect(getWidgetSize("medium", screen, { medium: { w: 340, h: 160 } })).toEqual({
      w: 340,
      h: 160,
    });
  });

  it("keeps every size wider than tall or square, and extra large twice as wide as large", () => {
    for (const sizes of Object.values(IPAD_SIZES)) {
      expect(sizes.small.w).toBe(sizes.small.h);
      expect(sizes.medium.h).toBe(sizes.small.h);
      expect(sizes.extraLarge.h).toBe(sizes.large.h);
      expect(sizes.extraLarge.w).toBeGreaterThan(sizes.large.w * 2);
    }
  });

  it("maps Scriptable families to layouts", () => {
    expect(layoutFamily("small")).toBe("small");
    expect(layoutFamily("extraLarge")).toBe("extraLarge");
    expect(layoutFamily("extraLargePortrait")).toBe("large");
    expect(layoutFamily("accessoryCircular")).toBeNull();
    expect(layoutFamily(null)).toBeNull();
  });
});

describe("chart geometry", () => {
  const series = { values: [100, 50, 75], label: "X", reverse: false };

  it("spans the width and keeps 4pt of vertical padding", () => {
    expect(graphPoints(series, 102, 48)).toEqual([
      { x: 1, y: 4 },
      { x: 51, y: 44 },
      { x: 101, y: 24 },
    ]);
  });

  it("draws better ranks (smaller numbers) higher", () => {
    const points = graphPoints({ ...series, reverse: true }, 102, 48);
    expect(points.map((p) => p.y)).toEqual([44, 4, 24]);
  });

  it("draws a flat line in the middle-bottom for constant values", () => {
    const flat = graphPoints({ values: [5, 5], label: "X", reverse: false }, 10, 20);
    expect(flat.map((p) => p.y)).toEqual([16, 16]);
  });

  it("sizes grade bars relative to the largest count", () => {
    const boxes = barGeometry(gradeItems(PROFILE.stats.grades), 300, 100);
    expect(boxes).toHaveLength(5);
    expect(boxes[4]?.h).toBe(76); // A: the largest count gets the full height
    expect(boxes[0]?.h).toBe(2); // SS+: tiny counts still show 2pt
    expect(boxes[0]?.w).toBe(28); // capped width
    expect(boxes[0]?.x).toBe(16);
  });

  it("picks rank history, then falls back to monthly plays", () => {
    expect(rankSeries(PROFILE, true)?.values).toHaveLength(45);
    const noHistory: WidgetProfile = { ...PROFILE, rankHistory: [] };
    expect(rankSeries(noHistory, true)?.label).toBe("MONTHLY PLAYS");
    expect(rankSeries(noHistory, false)).toBeNull();
    expect(monthlySeries(SPARSE)).toBeNull();
  });

  it("aspect-fills images", () => {
    expect(aspectFill({ width: 100, height: 100 }, { w: 200, h: 100 })).toEqual({
      x: 0,
      y: -50,
      w: 200,
      h: 200,
    });
  });
});

describe("slots", () => {
  function render(family: WidgetFamily, slots: Slots, profile = PROFILE) {
    const config = defaultConfig(profile.id);
    const node = nodeOf(
      renderWidget(recordingPlatform(), {
        profile,
        avatar: null,
        backgroundImage: null,
        family,
        size: getWidgetSize(family, { width: 1180, height: 820 }),
        config: { ...config, slots: { ...config.slots, [family]: slots } },
      }),
    );
    return { node, text: texts(node) };
  }

  it("shows the chosen stats", () => {
    const { text } = render("small", { hero: "globalRank", footerStart: "level", footerEnd: "pp" });
    expect(text).toEqual([
      "osu!",
      "Example Player",
      "#15,234",
      "GLOBAL RANK",
      "Lv. 101",
      "7,342pp",
    ]);
  });

  it("leaves empty slots out", () => {
    const empty = { hero: "none", footerStart: "none", footerEnd: "none" };
    expect(render("small", empty).text).toEqual(["osu!", "Example Player"]);

    const medium = render("medium", {
      ...defaultSlots("medium"),
      chart: "none",
      metricEnd: "none",
    });
    expect(medium.text).not.toContain("RANK HISTORY");
    expect(medium.text).not.toContain("COUNTRY");
    expect(medium.text).toContain("GLOBAL");
  });

  it("puts grades in a medium widget", () => {
    const { node } = render("medium", { ...defaultSlots("medium"), chart: "grades" });
    expect(calls(node, "drawTextInRect").map((args) => args[0])).toContain("SS+");
  });

  it("doesn't draw monthly plays twice in the extra large widget", () => {
    const noHistory: WidgetProfile = { ...PROFILE, rankHistory: [] };
    const { text } = render("extraLarge", defaultSlots("extraLarge"), noHistory);
    expect(text.filter((t) => t === "MONTHLY PLAYS")).toHaveLength(1);
    expect(text).toContain("History unavailable");
  });

  it("still falls back when monthly plays isn't shown elsewhere", () => {
    const noHistory: WidgetProfile = { ...PROFILE, rankHistory: [] };
    const slots = { ...defaultSlots("extraLarge"), chartStart: "grades" };
    const { text } = render("extraLarge", slots, noHistory);
    expect(text.filter((t) => t === "MONTHLY PLAYS")).toHaveLength(1);
  });

  it("lays out the remaining extra large stats evenly", () => {
    const slots = { ...defaultSlots("extraLarge"), stat2: "none", stat3: "none", barEnd: "none" };
    const { text } = render("extraLarge", slots);
    expect(text).toContain("ACCURACY");
    expect(text).toContain("PLAY TIME");
    expect(text).not.toContain("PLAYCOUNT");
    expect(text.filter((t) => t.startsWith("LEVEL"))).toHaveLength(0);
  });
});
