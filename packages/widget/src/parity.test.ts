/**
 * The TypeScript port must draw exactly what 3.1 drew. Both run against the same recording
 * platform with the same osu! API response; with the default config the call trees (every stack,
 * text, font, color, size, spacer and every point of every graph) must be identical.
 */
import { readFileSync } from "node:fs";
import { defaultConfig, WIDGET_FAMILIES, type WidgetFamily } from "@owb/config";
import { normalizeUser } from "@owb/osu";
import { apiUser, sparseApiUser } from "@owb/osu/testing";
import { describe, expect, it } from "vitest";
import type { ImageLike } from "./platform";
import { renderWidget } from "./render";
import { getWidgetSize } from "./sizes";
import { fakeImage, nodeOf, type RecNode, recordingPlatform, texts } from "./testing/recorder";

const LEGACY = readFileSync(new URL("../../../legacy/osu-widget-3.1.js", import.meta.url), "utf8")
  .replace('username: "SEU_USUARIO",', 'username: "x",')
  .replace('clientId: "SEU_CLIENT_ID",', 'clientId: "1",')
  .replace('clientSecret: "SEU_CLIENT_SECRET",', 'clientSecret: "test",');

const AVATAR = fakeImage("avatar");
const SCREENS = {
  "13-inch": { width: 1366, height: 1024 },
  "11-inch": { width: 1180, height: 820 },
  mini: { width: 1133, height: 744 },
} as const;

type Screen = { width: number; height: number };

async function runLegacy(
  user: Record<string, unknown>,
  family: WidgetFamily,
  screen: Screen,
  avatar: ImageLike | null,
): Promise<RecNode> {
  const P = recordingPlatform();
  let widget: unknown;
  const keychain = new Map<string, string>();

  class Request {
    method = "GET";
    headers: Record<string, string> = {};
    body: string | null = null;
    response = { statusCode: 200 };
    constructor(readonly url: string) {}
    async loadString() {
      const body = this.url.endsWith("/oauth/token")
        ? { access_token: "t", expires_in: 86400 }
        : user;
      return JSON.stringify(body);
    }
    async loadImage() {
      if (!avatar) throw new Error("offline");
      return avatar;
    }
  }

  const globals: Record<string, unknown> = {
    ...P,
    Request,
    Keychain: {
      contains: (k: string) => keychain.has(k),
      get: (k: string) => keychain.get(k),
      set: (k: string, v: string) => keychain.set(k, v),
    },
    FileManager: {
      local: () => ({
        joinPath: (a: string, b: string) => `${a}/${b}`,
        documentsDirectory: () => "/docs",
        fileExists: () => false,
        createDirectory() {},
        writeImage() {},
      }),
    },
    config: { runsInWidget: true, widgetFamily: family },
    Device: { screenSize: () => screen },
    Script: {
      setWidget(w: unknown) {
        widget = w;
      },
      complete() {},
    },
    console: { error() {}, log() {} },
  };

  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
  ) => (...values: unknown[]) => Promise<void>;
  const names = Object.keys(globals);
  await new AsyncFunction(...names, LEGACY)(...names.map((n) => globals[n]));

  const root = nodeOf(widget);
  // build() sets the refresh date after layout; the port's runtime does the same separately.
  return { ...root, ops: root.ops.filter((op) => op[1] !== "refreshAfterDate") };
}

function renderPort(
  user: Record<string, unknown>,
  family: WidgetFamily,
  screen: Screen,
  avatar: ImageLike | null,
): RecNode {
  const profile = normalizeUser(user, "osu");
  const widget = renderWidget(recordingPlatform(), {
    profile,
    avatar,
    backgroundImage: null,
    family,
    size: getWidgetSize(family, screen),
    config: defaultConfig(profile.id),
  });
  return nodeOf(widget);
}

describe("parity with the 3.1 widget", () => {
  for (const family of WIDGET_FAMILIES) {
    for (const [screenName, screen] of Object.entries(SCREENS)) {
      it(`${family} on ${screenName}`, async () => {
        const legacy = await runLegacy(apiUser(), family, screen, AVATAR);
        expect(texts(legacy)).not.toContain("Unable to load profile");
        expect(renderPort(apiUser(), family, screen, AVATAR)).toEqual(legacy);
      });
    }

    it(`${family} without avatar and with an almost empty profile`, async () => {
      const screen = SCREENS["11-inch"];
      const legacy = await runLegacy(sparseApiUser(), family, screen, null);
      expect(texts(legacy)).not.toContain("Unable to load profile");
      expect(renderPort(sparseApiUser(), family, screen, null)).toEqual(legacy);
    });
  }

  it("draws the expected text for the medium layout", async () => {
    const node = renderPort(apiUser(), "medium", SCREENS["11-inch"], AVATAR);
    expect(texts(node)).toEqual([
      "Example Player",
      "7,342 pp",
      "PERFORMANCE",
      "GLOBAL",
      "#15,234",
      "COUNTRY",
      "#612",
      "RANK HISTORY",
      "ACC 98.45%",
      "48,211 plays",
    ]);
  });
});
