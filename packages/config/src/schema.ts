import { defaultSlots, type Slots } from "./slots";
import { type GameMode, WIDGET_FAMILIES, type WidgetFamily } from "./vocab";

export const COLOR_KEYS = ["bg1", "bg2", "accent", "text", "muted", "line"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
/** `#RRGGBB`, uppercase. */
export type Colors = Readonly<Record<ColorKey, string>>;

/** The 3.1 palette. */
export const DEFAULT_COLORS: Colors = {
  bg1: "#211C2B",
  bg2: "#15131C",
  accent: "#ED4B9B",
  text: "#FFFFFF",
  muted: "#AAA5B5",
  line: "#393342",
};

/**
 * - gradient: bg1 → bg2 diagonal (the 3.1 look)
 * - solid: bg1
 * - cover: the player's osu! profile cover under a bg1 overlay
 * - image: an https image under a bg1 overlay
 */
export const BACKGROUND_KINDS = ["gradient", "solid", "cover", "image"] as const;
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number];

export interface Background {
  readonly kind: BackgroundKind;
  /** Only used by "image". */
  readonly imageUrl: string | null;
  /** Opacity of the bg1 overlay over an image, in percent (0–90). */
  readonly dim: number;
}

export interface SizeOverride {
  readonly w: number;
  readonly h: number;
}

export interface WidgetConfig {
  /** osu! user id (the website resolves usernames to ids). */
  readonly userId: number;
  readonly mode: GameMode;
  /** The size picked in the builder; used for the preview inside the Scriptable app. */
  readonly family: WidgetFamily;
  readonly colors: Colors;
  readonly background: Background;
  readonly slots: Readonly<Record<WidgetFamily, Slots>>;
  readonly refreshMinutes: number;
  /** Widget sizes in points, for iPads the built-in table gets wrong. */
  readonly sizeOverrides: Readonly<Partial<Record<WidgetFamily, SizeOverride>>>;
}

export const LIMITS = {
  userId: { min: 1, max: 2_147_483_647 },
  refreshMinutes: { min: 15, max: 720, default: 30 },
  dim: { min: 0, max: 90, default: 60 },
  imageUrlLength: 300,
  size: { min: 40, max: 1400 },
} as const;

export function defaultConfig(userId: number): WidgetConfig {
  return {
    userId,
    mode: "osu",
    family: "medium",
    colors: DEFAULT_COLORS,
    background: { kind: "gradient", imageUrl: null, dim: LIMITS.dim.default },
    slots: Object.fromEntries(WIDGET_FAMILIES.map((f) => [f, defaultSlots(f)])) as Record<
      WidgetFamily,
      Slots
    >,
    refreshMinutes: LIMITS.refreshMinutes.default,
    sizeOverrides: {},
  };
}
