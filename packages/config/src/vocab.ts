/** Vocabulary shared by the site, the worker and the Scriptable runtime. */

/** osu! API v2 ruleset names, in the order the site shows them. */
export const GAME_MODES = ["osu", "taiko", "fruits", "mania"] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** Scriptable widget families this project renders (iPad home screen). */
export const WIDGET_FAMILIES = ["small", "medium", "large", "extraLarge"] as const;
export type WidgetFamily = (typeof WIDGET_FAMILIES)[number];

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === "string" && (GAME_MODES as readonly string[]).includes(value);
}

export function isWidgetFamily(value: unknown): value is WidgetFamily {
  return typeof value === "string" && (WIDGET_FAMILIES as readonly string[]).includes(value);
}
