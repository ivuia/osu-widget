import {
  DEFAULT_COLORS,
  decodeConfig,
  defaultSlots,
  LAYOUT_SLOTS,
  validateConfig,
} from "@owb/config";
import { sampleProfile } from "@owb/osu";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import {
  type BuilderAction,
  builderReducer,
  configCode,
  configFromCode,
  initialState,
  PALETTES,
} from "./state";

const profile = sampleProfile("taiko");
const run = (...actions: BuilderAction[]) => actions.reduce(builderReducer, initialState);

describe("builderReducer", () => {
  it("has no code until a profile is picked", () => {
    expect(configCode(initialState)).toBeNull();
    const state = run({ type: "profile", profile });
    expect(state.config.userId).toBe(profile.id);
    expect(state.config.mode).toBe("taiko");
    expect(configCode(state)).toMatch(/^v1\./);
  });

  it("produces a valid config after any sequence of edits", () => {
    const state = run(
      { type: "profile", profile },
      { type: "family", family: "extraLarge" },
      { type: "mode", mode: "mania" },
      { type: "color", key: "accent", value: "66ccff" },
      { type: "slot", family: "extraLarge", id: "chart", value: "grades" },
      { type: "slot", family: "small", id: "hero", value: "none" },
      { type: "background", patch: { kind: "cover", dim: 40 } },
      { type: "refresh", minutes: 60 },
    );
    expect(validateConfig(state.config).ok).toBe(true);
    const decoded = decodeConfig(configCode(state) ?? "");
    expect(decoded.ok && decoded.value).toEqual(state.config);
    expect(state.config.colors.accent).toBe("#66CCFF");
  });

  it("ignores invalid colors and slot values", () => {
    const state = run(
      { type: "color", key: "text", value: "white" },
      { type: "slot", family: "medium", id: "chart", value: "pp" },
      { type: "slot", family: "medium", id: "nope", value: "pp" },
    );
    expect(state).toEqual(initialState);
  });

  it("keeps an image URL only for image backgrounds", () => {
    const image = run(
      { type: "profile", profile },
      { type: "background", patch: { kind: "image", imageUrl: "https://example.com/a.png" } },
    );
    expect(configCode(image)).not.toBeNull();
    const back = builderReducer(image, { type: "background", patch: { kind: "gradient" } });
    expect(back.config.background.imageUrl).toBeNull();

    const typing = builderReducer(image, {
      type: "background",
      patch: { imageUrl: "https://" },
    });
    expect(configCode(typing)).toBeNull(); // not a valid URL yet
  });

  it("resets a layout's slots", () => {
    const state = run(
      { type: "slot", family: "large", id: "chart", value: "none" },
      { type: "resetSlots", family: "large" },
    );
    expect(state.config.slots.large).toEqual(defaultSlots("large"));
  });

  it("loads configs from codes", () => {
    const state = run({ type: "profile", profile }, { type: "family", family: "small" });
    const code = configCode(state) ?? "";
    expect(configFromCode(`#${code}`)).toEqual(state.config);
    expect(configFromCode("#nonsense")).toBeNull();
    expect(configFromCode(null)).toBeNull();
  });
});

describe("palettes", () => {
  it.each(PALETTES)("$name keeps text and accent readable on its background", ({ colors }) => {
    for (const bg of [colors.bg1, colors.bg2]) {
      expect(contrastRatio(colors.text, bg)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(colors.muted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.accent, bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("starts with the original palette", () => {
    expect(PALETTES[0]?.colors).toEqual(DEFAULT_COLORS);
  });

  it("covers every slot with a label", async () => {
    const { SLOT_LABELS, VALUE_LABELS } = await import("./labels");
    for (const [family, defs] of Object.entries(LAYOUT_SLOTS)) {
      for (const def of defs) {
        expect(SLOT_LABELS[family as keyof typeof SLOT_LABELS][def.id]).toBeTruthy();
        expect(VALUE_LABELS[def.default]).toBeTruthy();
      }
    }
  });
});
