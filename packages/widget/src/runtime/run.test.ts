import { defaultConfig, encodeConfig, type WidgetConfig } from "@owb/config";
import { normalizeUser } from "@owb/osu";
import { apiUser } from "@owb/osu/testing";
import { describe, expect, it } from "vitest";
import { fakeHost, type Reply } from "../testing/fake-host";
import { calls, fakeImage, nodeOf, recordingPlatform, texts } from "../testing/recorder";
import { runWidget } from "./run";

const NOW = Date.UTC(2026, 11, 1, 12);
const PROFILE = normalizeUser(apiUser(), "osu", new Date(NOW));
const API = "https://api.example.test";
const AVATAR_URL = PROFILE.avatarUrl ?? "";
const AVATAR = fakeImage("avatar");

const ok = (): Reply => ({ status: 200, body: JSON.stringify(PROFILE) });
const fail = (status: number, code: string, message = "nope"): Reply => ({
  status,
  body: JSON.stringify({ error: { code, message } }),
});

function code(overrides: Partial<WidgetConfig> = {}) {
  return encodeConfig({ ...defaultConfig(PROFILE.id), ...overrides });
}

async function run(host: ReturnType<typeof fakeHost>, configCode = code()) {
  const result = await runWidget(host, recordingPlatform(), {
    configCode,
    apiBase: API,
    version: "4.0.0",
  });
  const node = nodeOf(result.widget);
  const refresh = node.ops.find((op) => op[1] === "refreshAfterDate");
  return {
    ...result,
    node,
    text: texts(node),
    refresh: refresh?.[0] === "set" ? refresh[2] : null,
  };
}

const at = (minutes: number) => `Date(${new Date(NOW + minutes * 60_000).toISOString()})`;

describe("runWidget", () => {
  it("fetches the profile from the Worker by id and mode and draws it", async () => {
    const host = fakeHost({ server: ok, images: { [AVATAR_URL]: AVATAR }, now: NOW });
    const r = await run(host, code({ mode: "taiko" }));
    expect(host.requests).toEqual([`${API}/v1/users/${PROFILE.id}?mode=taiko`]);
    expect(host.headers[0]).toEqual({ Accept: "application/json", "X-Widget-Version": "4.0.0" });
    expect(r.family).toBe("medium");
    expect(r.text).toContain("Example Player");
    expect(r.text).toContain("7,342 pp");
    expect(r.refresh).toBe(at(30));
  });

  it("schedules the next refresh from the config", async () => {
    const r = await run(fakeHost({ server: ok, now: NOW }), code({ refreshMinutes: 60 }));
    expect(r.refresh).toBe(at(60));
  });

  it("lets the widget's Parameter field override the embedded code", async () => {
    const host = fakeHost({ server: ok, widgetParameter: ` ${code({ mode: "mania" })} ` });
    await run(host, code({ mode: "osu" }));
    expect(host.requests[0]).toContain("mode=mania");
  });

  it("previews the size picked in the builder when run in the app", async () => {
    const host = fakeHost({ server: ok, runsInWidget: false, widgetFamily: null });
    const r = await run(host, code({ family: "extraLarge" }));
    expect(r.family).toBe("extraLarge");
    expect(r.text).toContain("GRADES");
  });

  it("explains a missing or broken config code", async () => {
    const empty = await run(fakeHost({ server: ok }), "");
    expect(empty.text.at(-1)).toMatch(/^No config code/);
    expect(empty.refresh).toBe(at(15));

    const broken = await run(fakeHost({ server: ok }), "v1.@@@");
    expect(broken.text.at(-1)).toMatch(/^Config code: /);
  });

  it("refuses to run without a widget server", async () => {
    const host = fakeHost({ server: ok });
    const result = await runWidget(host, recordingPlatform(), {
      configCode: code(),
      apiBase: "",
      version: "4.0.0",
    });
    expect(texts(nodeOf(result.widget)).at(-1)).toBe(
      "This script has no widget server configured.",
    );
    expect(host.requests).toEqual([]);
  });

  it("shows the cached profile when offline, and retries sooner", async () => {
    const files = new Map();
    await run(fakeHost({ server: ok, files }));
    const offline = fakeHost({ files });
    const r = await run(offline);
    expect(r.text).toContain("Example Player");
    expect(r.text).not.toContain("Unable to load profile");
    expect(offline.logs[0]).toMatch(/^Using cached profile/);
    expect(r.refresh).toBe(at(15));
  });

  it.each([
    [fail(503, "upstream_error"), true],
    [fail(429, "rate_limited"), true],
    [{ status: 200, body: "<html>" } as Reply, true],
    [fail(404, "user_not_found"), false],
    [fail(400, "invalid_request"), false],
  ])("on %j uses the cache: %s", async (reply, usesCache) => {
    const files = new Map();
    await run(fakeHost({ server: ok, files }));
    const r = await run(fakeHost({ server: () => reply, files }));
    expect(r.text.includes("Example Player")).toBe(usesCache);
  });

  it("explains Worker errors when nothing is cached", async () => {
    const notFound = await run(fakeHost({ server: () => fail(404, "user_not_found") }));
    expect(notFound.text.at(-1)).toMatch(/user not found/);

    const offline = await run(fakeHost({}));
    expect(offline.text.at(-1)).toBe("The Internet connection appears to be offline.");

    const proxy = await run(fakeHost({ server: () => ({ status: 502, body: "Bad gateway" }) }));
    expect(proxy.text.at(-1)).toMatch(/osu! is unavailable/);
  });

  it("downloads the avatar only when its URL changes", async () => {
    const files = new Map();
    const first = fakeHost({ server: ok, files, images: { [AVATAR_URL]: AVATAR } });
    await run(first);
    const second = fakeHost({ server: ok, files, images: { [AVATAR_URL]: AVATAR } });
    await run(second);
    expect(first.imageRequests).toEqual([AVATAR_URL]);
    expect(second.imageRequests).toEqual([]);

    const changed = { ...PROFILE, avatarUrl: "https://a.ppy.sh/31415926?2.jpeg" };
    const third = fakeHost({
      server: () => ({ status: 200, body: JSON.stringify(changed) }),
      files,
    });
    const r = await run(third);
    expect(third.imageRequests).toEqual(["https://a.ppy.sh/31415926?2.jpeg"]);
    // Download failed: the previous avatar is still drawn.
    expect(calls(r.node, "addImage")[0]).toEqual(["Image(avatar)"]);
  });

  it("draws the fallback avatar when there is none", async () => {
    const r = await run(fakeHost({ server: ok }));
    expect(r.text[0]).toBe("osu!");
  });

  it("shows a notice on Lock Screen sizes and maps extraLargePortrait to the large layout", async () => {
    const lock = await run(fakeHost({ server: ok, widgetFamily: "accessoryRectangular" }));
    expect(lock.family).toBeNull();
    expect(lock.text).toEqual(["osu!", "Use a Home Screen widget size."]);

    const portrait = await run(fakeHost({ server: ok, widgetFamily: "extraLargePortrait" }));
    expect(portrait.family).toBe("large");
  });

  it("draws the profile cover under an overlay", async () => {
    const coverUrl = PROFILE.coverUrl ?? "";
    const host = fakeHost({
      server: ok,
      images: { [coverUrl]: fakeImage("cover", 2000, 500) },
    });
    const r = await run(host, code({ background: { kind: "cover", imageUrl: null, dim: 70 } }));
    expect(host.imageRequests).toContain(coverUrl);
    expect(calls(r.node, "drawImageInRect")[0]).toEqual(["Image(cover)", "Rect(-145.5,0,620,155)"]);
    expect(calls(r.node, "setFillColor")).toContainEqual(["Color(#211C2B,0.7)"]);
  });

  it("falls back to the gradient when the background image fails", async () => {
    const r = await run(
      fakeHost({ server: ok }),
      code({ background: { kind: "image", imageUrl: "https://example.com/x.png", dim: 50 } }),
    );
    expect(calls(r.node, "drawImageInRect")).toEqual([]);
    expect(r.node.ops.some((op) => op[1] === "backgroundGradient")).toBe(true);
  });

  it("uses a solid background", async () => {
    const r = await run(
      fakeHost({ server: ok }),
      code({ background: { kind: "solid", imageUrl: null, dim: 60 } }),
    );
    expect(r.node.ops.find((op) => op[1] === "backgroundColor")).toEqual([
      "set",
      "backgroundColor",
      "Color(#211C2B,1)",
    ]);
  });
});
