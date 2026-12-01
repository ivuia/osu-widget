import { describe, expect, it } from "vitest";
import { GAME_MODES, isGameMode, isWidgetFamily, WIDGET_FAMILIES } from "./vocab";

describe("shared vocabulary", () => {
  it("lists the four osu! rulesets by their API names", () => {
    expect(GAME_MODES).toEqual(["osu", "taiko", "fruits", "mania"]);
  });

  it("lists the four supported widget families", () => {
    expect(WIDGET_FAMILIES).toEqual(["small", "medium", "large", "extraLarge"]);
  });

  it("accepts only known modes", () => {
    expect(isGameMode("mania")).toBe(true);
    expect(isGameMode("catch")).toBe(false);
    expect(isGameMode("OSU")).toBe(false);
    expect(isGameMode(undefined)).toBe(false);
  });

  it("accepts only known families", () => {
    expect(isWidgetFamily("extraLarge")).toBe(true);
    expect(isWidgetFamily("extraLargePortrait")).toBe(false);
    expect(isWidgetFamily("accessoryCircular")).toBe(false);
    expect(isWidgetFamily(null)).toBe(false);
  });
});
