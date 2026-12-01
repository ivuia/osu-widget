/**
 * Config codes: the text a user pastes into the widget script or the widget's Parameter field.
 *
 *   v1.<base64url of compact JSON>
 *
 * The JSON only holds what differs from the defaults, so a typical code is short. Its characters
 * (A–Z a–z 0–9 - _ .) need no escaping in a JavaScript string or in the Parameter field.
 *
 * Versioning: `CONFIG_VERSION` is the newest version this code understands. Older codes are
 * upgraded step by step through `MIGRATIONS`; newer ones are refused with a message asking for an
 * updated script. Adding an optional field with a default does not need a new version.
 */
import { decodeBase64Url, encodeBase64Url } from "./base64url";
import { BACKGROUND_KINDS, COLOR_KEYS, defaultConfig, type WidgetConfig } from "./schema";
import { decodeSlots, defaultSlots, encodeSlots, type Slots } from "./slots";
import { type Issue, type Result, validateConfig } from "./validate";
import { WIDGET_FAMILIES, type WidgetFamily } from "./vocab";

export const CONFIG_VERSION = 1;
export const MAX_CODE_LENGTH = 2048;

/** Compact JSON shape of version 1. Every field except `u` is optional (default when absent). */
interface CompactV1 {
  u: number;
  m?: string;
  f?: string;
  c?: string;
  b?: string;
  i?: string;
  d?: number;
  s?: Partial<Record<string, string>>;
  r?: number;
  z?: Partial<Record<string, [number, number]>>;
}

const FAMILY_CODES: Readonly<Record<WidgetFamily, string>> = {
  small: "s",
  medium: "m",
  large: "l",
  extraLarge: "x",
};
const BACKGROUND_CODES = { gradient: "g", solid: "s", cover: "c", image: "i" } as const;

const familyFromCode = (code: string) =>
  WIDGET_FAMILIES.find((f) => FAMILY_CODES[f] === code) ?? null;

/**
 * Upgrades compact JSON from version `n` to `n + 1`. Empty while only version 1 exists.
 * Example for a future v2: `MIGRATIONS[1] = (v1) => ({ ...v1, newField: v1.oldField })`.
 */
const MIGRATIONS: Readonly<
  Record<number, (compact: Record<string, unknown>) => Record<string, unknown>>
> = {};

function sameSlots(a: Slots, b: Slots): boolean {
  return Object.keys(b).every((id) => a[id] === b[id]);
}

/** Encodes a configuration. Throws if it isn't valid: the builder must never produce bad codes. */
export function encodeConfig(config: WidgetConfig): string {
  const checked = validateConfig(config);
  if (!checked.ok) {
    throw new Error(`Invalid config: ${checked.issues.map((i) => i.path).join(", ")}`);
  }
  const c = checked.value;
  const defaults = defaultConfig(c.userId);
  const compact: CompactV1 = { u: c.userId };

  if (c.mode !== defaults.mode) compact.m = c.mode;
  if (c.family !== defaults.family) compact.f = FAMILY_CODES[c.family];
  if (COLOR_KEYS.some((k) => c.colors[k] !== defaults.colors[k])) {
    compact.c = COLOR_KEYS.map((k) => c.colors[k].slice(1)).join("");
  }
  if (c.background.kind !== "gradient") compact.b = BACKGROUND_CODES[c.background.kind];
  if (c.background.imageUrl !== null) compact.i = c.background.imageUrl;
  if (c.background.dim !== defaults.background.dim) compact.d = c.background.dim;

  const slots: Partial<Record<string, string>> = {};
  for (const family of WIDGET_FAMILIES) {
    if (!sameSlots(c.slots[family], defaultSlots(family))) {
      slots[FAMILY_CODES[family]] = encodeSlots(family, c.slots[family]);
    }
  }
  if (Object.keys(slots).length > 0) compact.s = slots;

  if (c.refreshMinutes !== defaults.refreshMinutes) compact.r = c.refreshMinutes;

  const sizes: Partial<Record<string, [number, number]>> = {};
  for (const family of WIDGET_FAMILIES) {
    const size = c.sizeOverrides[family];
    if (size) sizes[FAMILY_CODES[family]] = [size.w, size.h];
  }
  if (Object.keys(sizes).length > 0) compact.z = sizes;

  return `v${CONFIG_VERSION}.${encodeBase64Url(JSON.stringify(compact))}`;
}

const invalid = (message: string, path = ""): Result<WidgetConfig> => ({
  ok: false,
  issues: [{ path, message }],
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Decodes and validates a config code. Never throws. */
export function decodeConfig(code: string): Result<WidgetConfig> {
  const trimmed = code.trim();
  if (trimmed.length === 0) return invalid("The config code is empty.");
  if (trimmed.length > MAX_CODE_LENGTH) return invalid("The config code is too long.");

  const match = /^v(\d{1,4})\.([A-Za-z0-9_-]+)$/.exec(trimmed);
  if (!match) return invalid("This doesn't look like a config code.");

  const version = Number(match[1]);
  if (version < 1) return invalid("Unknown config code version.");
  if (version > CONFIG_VERSION) {
    return invalid("This config code needs a newer version of the widget script.");
  }

  const json = decodeBase64Url(match[2] ?? "");
  if (json === null) return invalid("The config code is damaged.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return invalid("The config code is damaged.");
  }
  if (!isRecord(parsed)) return invalid("The config code is damaged.");

  let compact = parsed;
  for (let v = version; v < CONFIG_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) return invalid(`No migration from config version ${v}.`);
    compact = migrate(compact);
  }

  return expandV1(compact);
}

function expandV1(compact: Record<string, unknown>): Result<WidgetConfig> {
  const issues: Issue[] = [];
  if (typeof compact.u !== "number") return invalid("Missing osu! user id.", "userId");

  const base = defaultConfig(compact.u);
  const config = {
    ...base,
    colors: { ...base.colors },
    background: { ...base.background },
    slots: { ...base.slots },
    sizeOverrides: {} as Record<string, { w: number; h: number }>,
  };

  if (compact.m !== undefined) config.mode = compact.m as WidgetConfig["mode"];

  if (compact.f !== undefined) {
    const family = familyFromCode(String(compact.f));
    if (family) config.family = family;
    else issues.push({ path: "family", message: "Unknown widget size." });
  }

  if (compact.c !== undefined) {
    if (typeof compact.c === "string" && /^[0-9A-Fa-f]{36}$/.test(compact.c)) {
      const hex = compact.c;
      COLOR_KEYS.forEach((key, i) => {
        config.colors[key] = `#${hex.slice(i * 6, i * 6 + 6)}`;
      });
    } else {
      issues.push({ path: "colors", message: "Colors are damaged." });
    }
  }

  if (compact.b !== undefined) {
    const kind = BACKGROUND_KINDS.find((k) => BACKGROUND_CODES[k] === compact.b);
    if (kind) config.background.kind = kind;
    else issues.push({ path: "background.kind", message: "Unknown background." });
  }
  if (compact.i !== undefined) config.background.imageUrl = compact.i as string;
  if (compact.d !== undefined) config.background.dim = compact.d as number;

  if (compact.s !== undefined) {
    if (isRecord(compact.s)) {
      for (const [code, encoded] of Object.entries(compact.s)) {
        const family = familyFromCode(code);
        const slots = family && typeof encoded === "string" ? decodeSlots(family, encoded) : null;
        if (family && slots) config.slots[family] = slots;
        else issues.push({ path: `slots.${family ?? code}`, message: "Statistics are damaged." });
      }
    } else {
      issues.push({ path: "slots", message: "Statistics are damaged." });
    }
  }

  if (compact.r !== undefined) config.refreshMinutes = compact.r as number;

  if (compact.z !== undefined) {
    if (isRecord(compact.z)) {
      for (const [code, size] of Object.entries(compact.z)) {
        const family = familyFromCode(code);
        if (family && Array.isArray(size) && size.length === 2) {
          config.sizeOverrides[family] = { w: size[0], h: size[1] };
        } else {
          issues.push({ path: `sizeOverrides.${family ?? code}`, message: "Size is damaged." });
        }
      }
    } else {
      issues.push({ path: "sizeOverrides", message: "Sizes are damaged." });
    }
  }

  if (issues.length > 0) return { ok: false, issues };
  return validateConfig(config);
}

/** One line for an error widget or form message. */
export function describeIssues(issues: readonly Issue[]): string {
  const first = issues[0];
  if (!first) return "Invalid config.";
  const where = first.path ? `${first.path}: ` : "";
  const more = issues.length > 1 ? ` (+${issues.length - 1} more)` : "";
  return `${where}${first.message}${more}`;
}
