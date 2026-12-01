import { describe, expect, it } from "vitest";
import { defaultConfig } from "./schema";
import { decodeSlots, defaultSlots, encodeSlots, LAYOUT_SLOTS, STAT_KEYS, statSlot } from "./slots";
import { isValidImageUrl, normalizeHexColor, validateConfig } from "./validate";
import { WIDGET_FAMILIES } from "./vocab";

const paths = (input: unknown) => {
  const result = validateConfig(input);
  return result.ok ? [] : result.issues.map((i) => i.path);
};

describe("validateConfig", () => {
  it("accepts the default config", () => {
    expect(validateConfig(defaultConfig(1))).toEqual({ ok: true, value: defaultConfig(1) });
  });

  it("rejects non-objects", () => {
    expect(paths(null)).toEqual([""]);
    expect(paths("config")).toEqual([""]);
  });

  it("reports every invalid field at once", () => {
    const bad = {
      ...defaultConfig(1),
      userId: 0,
      mode: "std",
      family: "huge",
      colors: { ...defaultConfig(1).colors, text: "white" },
      refreshMinutes: 1000,
    };
    expect(paths(bad)).toEqual(["userId", "mode", "family", "colors.text", "refreshMinutes"]);
  });

  it("checks every slot against its kind", () => {
    const config = defaultConfig(1);
    const bad = {
      ...config,
      slots: {
        ...config.slots,
        medium: { ...config.slots.medium, chart: "pp", hero: "grades" },
      },
    };
    expect(paths(bad)).toEqual(["slots.medium.hero", "slots.medium.chart"]);
  });

  it("drops unknown properties from the result", () => {
    const result = validateConfig({ ...defaultConfig(1), extra: "<script>" });
    expect(result.ok && "extra" in result.value).toBe(false);
  });

  it("requires a URL only for image backgrounds", () => {
    const config = defaultConfig(1);
    const image = { kind: "image", imageUrl: "https://i.example.com/a.jpg", dim: 50 };
    expect(paths({ ...config, background: image })).toEqual([]);
    expect(paths({ ...config, background: { ...image, kind: "cover" } })).toEqual([
      "background.imageUrl",
    ]);
  });
});

describe("helpers", () => {
  it("normalizes hex colors", () => {
    expect(normalizeHexColor("ed4b9b")).toBe("#ED4B9B");
    expect(normalizeHexColor("#ED4B9B")).toBe("#ED4B9B");
    expect(normalizeHexColor("#fff")).toBeNull();
    expect(normalizeHexColor("#GGGGGG")).toBeNull();
    expect(normalizeHexColor(0xffffff)).toBeNull();
  });

  it("only accepts plain https image URLs", () => {
    expect(isValidImageUrl("https://assets.ppy.sh/a.jpg")).toBe(true);
    expect(isValidImageUrl("https://example.com:8443/x/y.png?a=1&b=%20")).toBe(true);
    expect(isValidImageUrl("http://example.com/a.jpg")).toBe(false);
    expect(isValidImageUrl("javascript:alert(1)")).toBe(false);
    expect(isValidImageUrl("https://example.com/<img>")).toBe(false);
    expect(isValidImageUrl(`https://example.com/${"a".repeat(300)}`)).toBe(false);
  });
});

describe("slots", () => {
  it("reproduces the 3.1 layouts by default", () => {
    expect(defaultSlots("small")).toEqual({
      hero: "pp",
      footerStart: "globalRank",
      footerEnd: "accuracy",
    });
    expect(encodeSlots("extraLarge", defaultSlots("extraLarge"))).toBe("pgcranxtmdal");
  });

  it("round-trips through the compact encoding", () => {
    for (const family of WIDGET_FAMILIES) {
      const slots = Object.fromEntries(LAYOUT_SLOTS[family].map((d) => [d.id, "none"]));
      expect(decodeSlots(family, encodeSlots(family, slots))).toEqual(slots);
    }
  });

  it("gives every stat a unique code", () => {
    const codes = STAT_KEYS.map((key) => encodeSlots("small", { hero: key }).charAt(0));
    expect(new Set(codes).size).toBe(STAT_KEYS.length);
    for (const key of STAT_KEYS) {
      expect(decodeSlots("small", encodeSlots("small", { hero: key }))?.hero).toBe(key);
    }
  });

  it("reads typed slot values", () => {
    expect(statSlot({ hero: "pp" }, "hero")).toBe("pp");
    expect(statSlot({ hero: "none" }, "hero")).toBeNull();
    expect(statSlot({ hero: "grades" }, "hero")).toBeNull();
    expect(statSlot({}, "hero")).toBeNull();
  });
});
