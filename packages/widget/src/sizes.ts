/** Widget sizes in points per iPad screen class, unchanged from 3.1. */
import type { SizeOverride, WidgetFamily } from "@owb/config";

export interface WidgetSize {
  readonly w: number;
  readonly h: number;
}

export type ScreenClass = "large" | "medium" | "compact";

export const IPAD_SIZES: Readonly<Record<ScreenClass, Readonly<Record<WidgetFamily, WidgetSize>>>> =
  {
    // iPad Pro 12.9" / 13"
    large: {
      small: { w: 170, h: 170 },
      medium: { w: 364, h: 170 },
      large: { w: 364, h: 382 },
      extraLarge: { w: 764, h: 382 },
    },
    // iPad Pro 11", Air, iPad 10.x
    medium: {
      small: { w: 155, h: 155 },
      medium: { w: 329, h: 155 },
      large: { w: 329, h: 345 },
      extraLarge: { w: 691, h: 345 },
    },
    // iPad mini, iPad 9.7"
    compact: {
      small: { w: 141, h: 141 },
      medium: { w: 305, h: 141 },
      large: { w: 305, h: 313 },
      extraLarge: { w: 634, h: 313 },
    },
  };

/** Screen size in points (either orientation). */
export function screenClass(screen: { width: number; height: number }): ScreenClass {
  const short = Math.min(screen.width, screen.height);
  return short >= 1000 ? "large" : short >= 800 ? "medium" : "compact";
}

export function getWidgetSize(
  family: WidgetFamily,
  screen: { width: number; height: number },
  overrides: Readonly<Partial<Record<WidgetFamily, SizeOverride>>> = {},
): WidgetSize {
  return overrides[family] ?? IPAD_SIZES[screenClass(screen)][family];
}

/**
 * Which layout draws a Scriptable widget family.
 *
 * - The four iPad home screen families draw their own layout.
 * - `extraLargePortrait` (iPadOS 27) draws the large layout at the large size.
 * - Lock Screen accessory families and anything unknown get null (an "unsupported size" notice).
 */
export function layoutFamily(family: string | null | undefined): WidgetFamily | null {
  switch (family) {
    case "small":
    case "medium":
    case "large":
    case "extraLarge":
      return family;
    case "extraLargePortrait":
      return "large";
    default:
      return null;
  }
}
