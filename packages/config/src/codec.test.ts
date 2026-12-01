import { describe, expect, it } from "vitest";
import { decodeBase64Url, encodeBase64Url } from "./base64url";
import { CONFIG_VERSION, decodeConfig, describeIssues, encodeConfig } from "./codec";
import { defaultConfig, type WidgetConfig } from "./schema";
import { defaultSlots } from "./slots";

const custom: WidgetConfig = {
  ...defaultConfig(7_562_902),
  mode: "mania",
  family: "extraLarge",
  colors: {
    bg1: "#101010",
    bg2: "#202020",
    accent: "#66CCFF",
    text: "#FAFAFA",
    muted: "#909090",
    line: "#333333",
  },
  background: { kind: "image", imageUrl: "https://example.com/bg.png?w=800&h=400", dim: 45 },
  slots: {
    ...defaultConfig(1).slots,
    small: { hero: "globalRank", footerStart: "none", footerEnd: "level" },
    extraLarge: { ...defaultSlots("extraLarge"), chart: "grades", barEnd: "none" },
  },
  refreshMinutes: 60,
  sizeOverrides: { medium: { w: 340, h: 160 } },
};

describe("base64url", () => {
  it("matches Node's implementation for every length and character", () => {
    let text = "";
    for (let i = 0; i < 200; i++) {
      text += String.fromCharCode((i * 37) % 128);
      const expected = Buffer.from(text, "latin1").toString("base64url");
      expect(encodeBase64Url(text)).toBe(expected);
      expect(decodeBase64Url(expected)).toBe(text);
    }
  });

  it("rejects non-ASCII input and invalid encodings", () => {
    expect(() => encodeBase64Url("é")).toThrow();
    expect(decodeBase64Url("a")).toBeNull();
    expect(decodeBase64Url("ab+c")).toBeNull();
    expect(decodeBase64Url("ab=c")).toBeNull();
    expect(decodeBase64Url(Buffer.from([200, 201, 202]).toString("base64url"))).toBeNull();
  });
});

describe("encodeConfig / decodeConfig", () => {
  it("round-trips the default config into a short code", () => {
    const config = defaultConfig(2);
    const code = encodeConfig(config);
    expect(code).toBe(`v1.${Buffer.from('{"u":2}').toString("base64url")}`);
    expect(decodeConfig(code)).toEqual({ ok: true, value: config });
  });

  it("round-trips every customizable field", () => {
    const code = encodeConfig(custom);
    expect(decodeConfig(code)).toEqual({ ok: true, value: custom });
    expect(code.length).toBeLessThan(300);
  });

  it("produces only characters that are safe in a JS string and the Parameter field", () => {
    expect(encodeConfig(custom)).toMatch(/^v\d+\.[A-Za-z0-9_-]+$/);
  });

  it("stores colors without the hash and normalizes their case", () => {
    const lower = {
      ...defaultConfig(3),
      colors: { ...defaultConfig(3).colors, accent: "#abcdef" },
    };
    const decoded = decodeConfig(encodeConfig(lower));
    expect(decoded.ok && decoded.value.colors.accent).toBe("#ABCDEF");
  });

  it("ignores whitespace around the code", () => {
    expect(decodeConfig(`  ${encodeConfig(custom)}\n`).ok).toBe(true);
  });

  it("refuses to encode an invalid config", () => {
    expect(() => encodeConfig({ ...custom, refreshMinutes: 1 })).toThrow(/refreshMinutes/);
  });

  const code = (json: string, version = CONFIG_VERSION) =>
    `v${version}.${Buffer.from(json).toString("base64url")}`;

  it.each([
    ["", "empty"],
    ["hello", "doesn't look like"],
    ["v1.!!!", "doesn't look like"],
    ["v1.a", "damaged"],
    [code("not json"), "damaged"],
    [code("[1,2]"), "damaged"],
    [code("{}"), "user id"],
    [code('{"u":1}', 0), "Unknown config code version"],
    [code('{"u":1}', 2), "newer version"],
    [`v1.${"A".repeat(3000)}`, "too long"],
  ])("rejects %j (%s)", (input, message) => {
    const result = decodeConfig(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(describeIssues(result.issues)).toContain(message);
  });

  it.each([
    ['{"u":-5}', "userId"],
    ['{"u":1.5}', "userId"],
    ['{"u":1,"m":"catch"}', "mode"],
    ['{"u":1,"f":"q"}', "family"],
    ['{"u":1,"c":"zz"}', "colors"],
    ['{"u":1,"b":"x"}', "background.kind"],
    ['{"u":1,"b":"i"}', "background.imageUrl"],
    ['{"u":1,"b":"i","i":"http://example.com/a.png"}', "background.imageUrl"],
    ['{"u":1,"b":"i","i":"https://example.com/a b.png"}', "background.imageUrl"],
    ['{"u":1,"b":"i","i":"https://example.com/\\"onload=\\"x"}', "background.imageUrl"],
    ['{"u":1,"i":"https://example.com/a.png"}', "background.imageUrl"],
    ['{"u":1,"d":95}', "background.dim"],
    ['{"u":1,"s":{"s":"pg"}}', "slots.small"],
    ['{"u":1,"s":{"s":"prr"}}', "slots.small"],
    ['{"u":1,"s":{"q":"pga"}}', "slots.q"],
    ['{"u":1,"r":5}', "refreshMinutes"],
    ['{"u":1,"z":{"m":[10,10]}}', "sizeOverrides.medium"],
    ['{"u":1,"z":{"m":"big"}}', "sizeOverrides.medium"],
  ])("reports the bad field in %s", (json, path) => {
    const result = decodeConfig(code(json));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.path)).toContain(path);
  });

  it("ignores unknown fields so additive changes don't need a new version", () => {
    const result = decodeConfig(code('{"u":9,"future":true}'));
    expect(result).toEqual({ ok: true, value: defaultConfig(9) });
  });
});
