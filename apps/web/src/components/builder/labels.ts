import type { BackgroundKind, ColorKey, GameMode, WidgetFamily } from "@owb/config";

export const FAMILY_LABELS: Record<WidgetFamily, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  extraLarge: "Extra large",
};

export const MODE_LABELS: Record<GameMode, string> = {
  osu: "osu!",
  taiko: "taiko",
  fruits: "catch",
  mania: "mania",
};

/** What each slot is, in the words of where it sits. */
export const SLOT_LABELS: Record<WidgetFamily, Record<string, string>> = {
  small: { hero: "Big number", footerStart: "Bottom left", footerEnd: "Bottom right" },
  medium: {
    hero: "Big number",
    metricStart: "Top left",
    metricEnd: "Top right",
    chart: "Graph",
    footerStart: "Bottom left",
    footerEnd: "Bottom right",
  },
  large: {
    hero: "Big number",
    metricStart: "First row, left",
    metricEnd: "First row, right",
    chart: "Graph",
    rowStart: "Last row, left",
    rowEnd: "Last row, right",
  },
  extraLarge: {
    hero: "Big number",
    metricStart: "Under it, left",
    metricEnd: "Under it, right",
    chart: "Left graph",
    stat1: "Top row, 1st",
    stat2: "Top row, 2nd",
    stat3: "Top row, 3rd",
    stat4: "Top row, 4th",
    chartStart: "Middle graph",
    chartEnd: "Right graph",
    barStart: "Bottom bar, left",
    barEnd: "Bottom bar, right",
  },
};

export const VALUE_LABELS: Record<string, string> = {
  pp: "Performance (pp)",
  globalRank: "Global rank",
  countryRank: "Country rank",
  accuracy: "Accuracy",
  playCount: "Playcount",
  maxCombo: "Max combo",
  playTime: "Play time",
  level: "Level",
  rankHistory: "Rank history",
  monthlyPlaycount: "Monthly playcount",
  grades: "Grades",
  none: "Nothing",
};

export const COLOR_LABELS: Record<ColorKey, string> = {
  bg1: "Background, top",
  bg2: "Background, bottom",
  accent: "Accent",
  text: "Text",
  muted: "Labels",
  line: "Bar track",
};

export const BACKGROUND_LABELS: Record<BackgroundKind, string> = {
  gradient: "Gradient",
  solid: "Solid",
  cover: "Profile cover",
  image: "Image link",
};
