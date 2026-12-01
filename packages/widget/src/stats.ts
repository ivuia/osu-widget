/**
 * How each statistic reads in each kind of slot. The defaults of every layout produce exactly the
 * strings 3.1 drew (e.g. "#15,234", "ACC 98.45%", "48,211 plays", "7,342 pp" / "PERFORMANCE").
 */
import type { StatKey } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import { fmt, fmtAcc, fmtHours, fmtPP, MISSING } from "./format";

const rank = (v: number | null) => `#${fmt(v)}`;
const country = (p: WidgetProfile) =>
  p.countryCode ? `${p.countryCode} ${rank(p.stats.countryRank)}` : rank(p.stats.countryRank);
const level = (v: number | null) => (v === null ? MISSING : String(v));

/** Big accent number with a caption underneath (the "pp block"). */
export function heroText(p: WidgetProfile, key: StatKey): { value: string; caption: string } {
  const s = p.stats;
  switch (key) {
    case "pp":
      return { value: `${fmtPP(s.pp)} pp`, caption: "PERFORMANCE" };
    case "globalRank":
      return { value: rank(s.globalRank), caption: "GLOBAL RANK" };
    case "countryRank":
      return { value: rank(s.countryRank), caption: `${p.countryCode ?? "COUNTRY"} RANK` };
    case "accuracy":
      return { value: fmtAcc(s.accuracy), caption: "ACCURACY" };
    case "playCount":
      return { value: fmt(s.playCount), caption: "PLAYCOUNT" };
    case "maxCombo":
      return { value: `${fmt(s.maxCombo)}x`, caption: "MAX COMBO" };
    case "playTime":
      return { value: fmtHours(s.playTime), caption: "PLAY TIME" };
    case "level":
      return { value: level(s.level), caption: "LEVEL" };
  }
}

/** Small uppercase label above a white value. */
export function metricText(p: WidgetProfile, key: StatKey): { label: string; value: string } {
  const s = p.stats;
  switch (key) {
    case "pp":
      return { label: "pp", value: fmtPP(s.pp) };
    case "globalRank":
      return { label: "Global", value: rank(s.globalRank) };
    case "countryRank":
      return { label: "Country", value: rank(s.countryRank) };
    case "accuracy":
      return { label: "Accuracy", value: fmtAcc(s.accuracy) };
    case "playCount":
      return { label: "Playcount", value: fmt(s.playCount) };
    case "maxCombo":
      return { label: "Max combo", value: fmt(s.maxCombo) };
    case "playTime":
      return { label: "Play time", value: fmtHours(s.playTime) };
    case "level":
      return { label: "Level", value: level(s.level) };
  }
}

/** One self-explanatory string, value first (small widget footer). */
export function bareText(p: WidgetProfile, key: StatKey): string {
  const s = p.stats;
  switch (key) {
    case "pp":
      return `${fmtPP(s.pp)}pp`;
    case "globalRank":
      return rank(s.globalRank);
    case "countryRank":
      return country(p);
    case "accuracy":
      return fmtAcc(s.accuracy);
    case "playCount":
      return `${fmt(s.playCount)} plays`;
    case "maxCombo":
      return `${fmt(s.maxCombo)}x`;
    case "playTime":
      return fmtHours(s.playTime);
    case "level":
      return `Lv. ${level(s.level)}`;
  }
}

/** One string with a short tag (medium widget footer). */
export function taggedText(p: WidgetProfile, key: StatKey): string {
  const s = p.stats;
  switch (key) {
    case "pp":
      return `${fmtPP(s.pp)} pp`;
    case "globalRank":
      return rank(s.globalRank);
    case "countryRank":
      return country(p);
    case "accuracy":
      return `ACC ${fmtAcc(s.accuracy)}`;
    case "playCount":
      return `${fmt(s.playCount)} plays`;
    case "maxCombo":
      return `MAX ${fmt(s.maxCombo)}x`;
    case "playTime":
      return `${fmtHours(s.playTime)} played`;
    case "level":
      return `LV ${level(s.level)}`;
  }
}
