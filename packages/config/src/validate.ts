import {
  BACKGROUND_KINDS,
  type Background,
  COLOR_KEYS,
  type Colors,
  LIMITS,
  type SizeOverride,
  type WidgetConfig,
} from "./schema";
import { isAllowedSlotValue, LAYOUT_SLOTS, type Slots } from "./slots";
import { isGameMode, isWidgetFamily, WIDGET_FAMILIES, type WidgetFamily } from "./vocab";

export interface Issue {
  /** Dotted path of the offending value, e.g. `colors.accent`. */
  readonly path: string;
  readonly message: string;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly Issue[] };

const HEX_COLOR = /^#[0-9A-F]{6}$/;
// RFC 3986 characters only: no spaces, quotes, angle brackets or backslashes.
const HTTPS_URL =
  /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:[/?#][A-Za-z0-9\-._~:/?#[\]@!$&()*+,;=%]*)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIntIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

/** Accepts `#rgb`-free 6-digit hex with or without `#`, any case. Returns `#RRGGBB` or null. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = (value.startsWith("#") ? value : `#${value}`).toUpperCase();
  return HEX_COLOR.test(hex) ? hex : null;
}

export function isValidImageUrl(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= LIMITS.imageUrlLength && HTTPS_URL.test(value)
  );
}

/**
 * Checks a full configuration object. Unknown properties are ignored; every known property is
 * required. On success, colors are returned normalized to `#RRGGBB`.
 */
export function validateConfig(input: unknown): Result<WidgetConfig> {
  const issues: Issue[] = [];
  const fail = (path: string, message: string) => issues.push({ path, message });

  if (!isRecord(input))
    return { ok: false, issues: [{ path: "", message: "Expected an object." }] };

  if (!isIntIn(input.userId, LIMITS.userId.min, LIMITS.userId.max)) {
    fail("userId", "Must be a positive whole number.");
  }
  if (!isGameMode(input.mode)) fail("mode", "Must be osu, taiko, fruits or mania.");
  if (!isWidgetFamily(input.family)) fail("family", "Must be small, medium, large or extraLarge.");

  const colors: Record<string, string> = {};
  if (isRecord(input.colors)) {
    for (const key of COLOR_KEYS) {
      const hex = normalizeHexColor(input.colors[key]);
      if (hex) colors[key] = hex;
      else fail(`colors.${key}`, "Must be a 6-digit hex color.");
    }
  } else {
    fail("colors", "Expected an object.");
  }

  const bg = input.background;
  if (isRecord(bg)) {
    if (!(BACKGROUND_KINDS as readonly unknown[]).includes(bg.kind)) {
      fail("background.kind", "Must be gradient, solid, cover or image.");
    }
    if (bg.kind === "image" ? !isValidImageUrl(bg.imageUrl) : bg.imageUrl !== null) {
      fail(
        "background.imageUrl",
        bg.kind === "image"
          ? `Must be an https URL of at most ${LIMITS.imageUrlLength} characters.`
          : "Must be null unless the background is an image.",
      );
    }
    if (!isIntIn(bg.dim, LIMITS.dim.min, LIMITS.dim.max)) {
      fail("background.dim", `Must be a whole number from ${LIMITS.dim.min} to ${LIMITS.dim.max}.`);
    }
  } else {
    fail("background", "Expected an object.");
  }

  if (isRecord(input.slots)) {
    for (const family of WIDGET_FAMILIES) {
      const slots = input.slots[family];
      if (!isRecord(slots)) {
        fail(`slots.${family}`, "Expected an object.");
        continue;
      }
      for (const def of LAYOUT_SLOTS[family]) {
        if (!isAllowedSlotValue(def.kind, slots[def.id])) {
          fail(`slots.${family}.${def.id}`, `Not a valid ${def.kind} for this slot.`);
        }
      }
    }
  } else {
    fail("slots", "Expected an object.");
  }

  const { min, max } = LIMITS.refreshMinutes;
  if (!isIntIn(input.refreshMinutes, min, max)) {
    fail("refreshMinutes", `Must be a whole number from ${min} to ${max}.`);
  }

  if (isRecord(input.sizeOverrides)) {
    for (const [family, size] of Object.entries(input.sizeOverrides)) {
      if (!isWidgetFamily(family)) {
        fail(`sizeOverrides.${family}`, "Unknown widget size.");
      } else if (
        !isRecord(size) ||
        !isIntIn(size.w, LIMITS.size.min, LIMITS.size.max) ||
        !isIntIn(size.h, LIMITS.size.min, LIMITS.size.max)
      ) {
        fail(
          `sizeOverrides.${family}`,
          `Width and height must be whole numbers from ${LIMITS.size.min} to ${LIMITS.size.max}.`,
        );
      }
    }
  } else {
    fail("sizeOverrides", "Expected an object.");
  }

  if (issues.length > 0) return { ok: false, issues };

  const valid = input as unknown as WidgetConfig;
  const background = valid.background;
  return {
    ok: true,
    value: {
      userId: valid.userId,
      mode: valid.mode,
      family: valid.family,
      colors: colors as Colors,
      background: {
        kind: background.kind,
        imageUrl: background.imageUrl,
        dim: background.dim,
      } satisfies Background,
      slots: Object.fromEntries(
        WIDGET_FAMILIES.map((f) => [
          f,
          Object.fromEntries(LAYOUT_SLOTS[f].map((d) => [d.id, valid.slots[f][d.id] as string])),
        ]),
      ) as Record<WidgetFamily, Slots>,
      refreshMinutes: valid.refreshMinutes,
      sizeOverrides: Object.fromEntries(
        Object.entries(valid.sizeOverrides).map(([f, s]) => [f, { w: s.w, h: s.h }]),
      ) as Partial<Record<WidgetFamily, SizeOverride>>,
    },
  };
}
