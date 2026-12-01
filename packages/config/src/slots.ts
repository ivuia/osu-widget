/**
 * What each layout can show, slot by slot.
 *
 * Every layout has a fixed set of slots. A slot has a kind (a single statistic, a chart or a
 * progress bar) and accepts the values of that kind, or "none" to leave it empty. The defaults
 * reproduce the original 3.1 widget exactly.
 */
import type { WidgetFamily } from "./vocab";

export const STAT_KEYS = [
  "pp",
  "globalRank",
  "countryRank",
  "accuracy",
  "playCount",
  "maxCombo",
  "playTime",
  "level",
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const CHART_KEYS = ["rankHistory", "monthlyPlaycount", "grades"] as const;
export type ChartKey = (typeof CHART_KEYS)[number];

export const BAR_KEYS = ["accuracy", "level"] as const;
export type BarKey = (typeof BAR_KEYS)[number];

export const NONE = "none";
export type None = typeof NONE;

export type SlotKind = "stat" | "chart" | "bar";

export interface SlotDef {
  readonly id: string;
  readonly kind: SlotKind;
  readonly default: string;
}

/** Slot id → selected value (a key of the slot's kind, or "none"). */
export type Slots = Readonly<Record<string, string>>;

const stat = (id: string, value: StatKey): SlotDef => ({ id, kind: "stat", default: value });
const chart = (id: string, value: ChartKey): SlotDef => ({ id, kind: "chart", default: value });
const bar = (id: string, value: BarKey): SlotDef => ({ id, kind: "bar", default: value });

/** Slots in layout order. The order is also the order of the encoded slot string. */
export const LAYOUT_SLOTS: Readonly<Record<WidgetFamily, readonly SlotDef[]>> = {
  small: [stat("hero", "pp"), stat("footerStart", "globalRank"), stat("footerEnd", "accuracy")],
  medium: [
    stat("hero", "pp"),
    stat("metricStart", "globalRank"),
    stat("metricEnd", "countryRank"),
    chart("chart", "rankHistory"),
    stat("footerStart", "accuracy"),
    stat("footerEnd", "playCount"),
  ],
  large: [
    stat("hero", "pp"),
    stat("metricStart", "globalRank"),
    stat("metricEnd", "countryRank"),
    chart("chart", "rankHistory"),
    stat("rowStart", "accuracy"),
    stat("rowEnd", "playCount"),
  ],
  extraLarge: [
    stat("hero", "pp"),
    stat("metricStart", "globalRank"),
    stat("metricEnd", "countryRank"),
    chart("chart", "rankHistory"),
    stat("stat1", "accuracy"),
    stat("stat2", "playCount"),
    stat("stat3", "maxCombo"),
    stat("stat4", "playTime"),
    chart("chartStart", "monthlyPlaycount"),
    chart("chartEnd", "grades"),
    bar("barStart", "accuracy"),
    bar("barEnd", "level"),
  ],
};

const KEYS: Readonly<Record<SlotKind, readonly string[]>> = {
  stat: STAT_KEYS,
  chart: CHART_KEYS,
  bar: BAR_KEYS,
};

/** One character per value, used by the compact config code. */
const CODES: Readonly<Record<SlotKind, Readonly<Record<string, string>>>> = {
  stat: {
    pp: "p",
    globalRank: "g",
    countryRank: "c",
    accuracy: "a",
    playCount: "n",
    maxCombo: "x",
    playTime: "t",
    level: "l",
    none: "_",
  },
  chart: { rankHistory: "r", monthlyPlaycount: "m", grades: "d", none: "_" },
  bar: { accuracy: "a", level: "l", none: "_" },
};

export function allowedSlotValues(kind: SlotKind): readonly string[] {
  return [...KEYS[kind], NONE];
}

export function isAllowedSlotValue(kind: SlotKind, value: unknown): value is string {
  return typeof value === "string" && allowedSlotValues(kind).includes(value);
}

export function defaultSlots(family: WidgetFamily): Slots {
  return Object.fromEntries(LAYOUT_SLOTS[family].map((s) => [s.id, s.default]));
}

export function encodeSlots(family: WidgetFamily, slots: Slots): string {
  return LAYOUT_SLOTS[family]
    .map((def) => {
      const code = CODES[def.kind][slots[def.id] ?? def.default];
      if (code === undefined) throw new Error(`Invalid value for slot ${family}.${def.id}`);
      return code;
    })
    .join("");
}

/** Returns null when the string doesn't match the family's slots. */
export function decodeSlots(family: WidgetFamily, encoded: string): Slots | null {
  const defs = LAYOUT_SLOTS[family];
  if (encoded.length !== defs.length) return null;
  const slots: Record<string, string> = {};
  for (const [index, def] of defs.entries()) {
    const char = encoded[index];
    const entry = Object.entries(CODES[def.kind]).find(([, code]) => code === char);
    if (!entry) return null;
    slots[def.id] = entry[0];
  }
  return slots;
}

function pick<T extends string>(slots: Slots, id: string, keys: readonly T[]): T | null {
  const value = slots[id];
  return value !== undefined && (keys as readonly string[]).includes(value) ? (value as T) : null;
}

/** The statistic in a slot, or null when it is empty or unknown. */
export function statSlot(slots: Slots, id: string): StatKey | null {
  return pick(slots, id, STAT_KEYS);
}

export function chartSlot(slots: Slots, id: string): ChartKey | null {
  return pick(slots, id, CHART_KEYS);
}

export function barSlot(slots: Slots, id: string): BarKey | null {
  return pick(slots, id, BAR_KEYS);
}
