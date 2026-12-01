/** Builder state: the widget config being edited and the profile it was made for. */
import {
  type Background,
  type ColorKey,
  type Colors,
  DEFAULT_COLORS,
  decodeConfig,
  defaultConfig,
  defaultSlots,
  encodeConfig,
  type GameMode,
  isAllowedSlotValue,
  LAYOUT_SLOTS,
  normalizeHexColor,
  type WidgetConfig,
  type WidgetFamily,
} from "@owb/config";
import type { WidgetProfile } from "@owb/osu";

export interface BuilderState {
  /** userId is 0 until a profile is picked. */
  readonly config: WidgetConfig;
  readonly profile: WidgetProfile | null;
}

export type BuilderAction =
  | { type: "profile"; profile: WidgetProfile }
  | { type: "clearProfile" }
  | { type: "mode"; mode: GameMode }
  | { type: "family"; family: WidgetFamily }
  | { type: "color"; key: ColorKey; value: string }
  | { type: "palette"; colors: Colors }
  | { type: "background"; patch: Partial<Background> }
  | { type: "slot"; family: WidgetFamily; id: string; value: string }
  | { type: "resetSlots"; family: WidgetFamily }
  | { type: "refresh"; minutes: number }
  | { type: "load"; config: WidgetConfig };

export const initialState: BuilderState = { config: defaultConfig(0), profile: null };

export function builderReducer(state: BuilderState, action: BuilderAction): BuilderState {
  const { config } = state;
  switch (action.type) {
    case "profile":
      return {
        profile: action.profile,
        config: { ...config, userId: action.profile.id, mode: action.profile.mode },
      };
    case "clearProfile":
      return { profile: null, config: { ...config, userId: 0 } };
    case "mode":
      return { ...state, config: { ...config, mode: action.mode } };
    case "family":
      return { ...state, config: { ...config, family: action.family } };
    case "color": {
      const hex = normalizeHexColor(action.value);
      if (!hex) return state;
      return { ...state, config: { ...config, colors: { ...config.colors, [action.key]: hex } } };
    }
    case "palette":
      return { ...state, config: { ...config, colors: action.colors } };
    case "background": {
      const background = { ...config.background, ...action.patch };
      // Only image backgrounds keep a URL, so codes stay valid and short.
      if (background.kind !== "image") background.imageUrl = null;
      else if (background.imageUrl === null) background.imageUrl = "";
      return { ...state, config: { ...config, background } };
    }
    case "slot": {
      const def = LAYOUT_SLOTS[action.family].find((d) => d.id === action.id);
      if (!def || !isAllowedSlotValue(def.kind, action.value)) return state;
      const slots = { ...config.slots[action.family], [action.id]: action.value };
      return {
        ...state,
        config: { ...config, slots: { ...config.slots, [action.family]: slots } },
      };
    }
    case "resetSlots":
      return {
        ...state,
        config: {
          ...config,
          slots: { ...config.slots, [action.family]: defaultSlots(action.family) },
        },
      };
    case "refresh":
      return { ...state, config: { ...config, refreshMinutes: action.minutes } };
    case "load":
      return { profile: null, config: action.config };
  }
}

/** The config code for the current state, or null while it can't be encoded (no account yet). */
export function configCode(state: BuilderState): string | null {
  if (state.config.userId < 1) return null;
  try {
    return encodeConfig(state.config);
  } catch {
    return null; // e.g. an image background whose URL isn't valid yet
  }
}

/** A config from a URL hash (`#v1.…`) or saved code; null if it isn't one. */
export function configFromCode(code: string | null | undefined): WidgetConfig | null {
  if (!code) return null;
  const decoded = decodeConfig(code.replace(/^#/, ""));
  return decoded.ok ? decoded.value : null;
}

export interface Palette {
  readonly name: string;
  readonly colors: Colors;
}

export const PALETTES: readonly Palette[] = [
  { name: "Default", colors: DEFAULT_COLORS },
  {
    name: "Night",
    colors: {
      bg1: "#1A1F2E",
      bg2: "#0F121B",
      accent: "#66CCFF",
      text: "#FFFFFF",
      muted: "#9BA6BF",
      line: "#2C3447",
    },
  },
  {
    name: "Forest",
    colors: {
      bg1: "#1C2620",
      bg2: "#111814",
      accent: "#8BE28B",
      text: "#F4FFF4",
      muted: "#A3B8A8",
      line: "#2F3D33",
    },
  },
  {
    name: "Sakura",
    colors: {
      bg1: "#FFF3F7",
      bg2: "#F8E1EA",
      accent: "#D6337F",
      text: "#2B1A22",
      muted: "#6B5260",
      line: "#EBCAD8",
    },
  },
  {
    name: "Mono",
    colors: {
      bg1: "#202020",
      bg2: "#141414",
      accent: "#FFFFFF",
      text: "#FFFFFF",
      muted: "#A0A0A0",
      line: "#3A3A3A",
    },
  },
];

export const REFRESH_OPTIONS = [15, 30, 60, 120, 240, 480, 720] as const;
