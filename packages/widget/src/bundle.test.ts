/**
 * Builds the real dist script and runs it as Scriptable would: one file, Scriptable's globals,
 * top-level await. Also checks what must never be in it.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultConfig, encodeConfig } from "@owb/config";
import { normalizeUser } from "@owb/osu";
import { apiUser } from "@owb/osu/testing";
import { beforeAll, describe, expect, it } from "vitest";
import { nodeOf, recordingPlatform, texts } from "./testing/recorder";

const API = "https://api.example.test";
let script = "";

beforeAll(() => {
  const out = join(mkdtempSync(join(tmpdir(), "owb-")), "osu-widget.js");
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL("../scripts/build.mjs", import.meta.url)), "--outfile", out],
    { env: { ...process.env, WIDGET_API_BASE_URL: API }, stdio: "pipe" },
  );
  script = readFileSync(out, "utf8");
}, 60_000);

async function runScript(source: string, parameter: string | null = null) {
  const profile = normalizeUser(apiUser(), "osu");
  let widget: unknown;
  const requested: string[] = [];
  const files = new Map<string, unknown>();

  class Request {
    headers: Record<string, string> = {};
    timeoutInterval = 60;
    response: { statusCode?: number } = {};
    constructor(readonly url: string) {}
    async loadString() {
      requested.push(this.url);
      this.response = { statusCode: 200 };
      return JSON.stringify(profile);
    }
    async loadImage(): Promise<never> {
      throw new Error("offline");
    }
  }

  const globals: Record<string, unknown> = {
    ...recordingPlatform(),
    Request,
    args: { widgetParameter: parameter },
    config: { runsInWidget: true, widgetFamily: "large" },
    Device: { screenSize: () => ({ width: 1366, height: 1024 }) },
    Script: {
      setWidget(w: unknown) {
        widget = w;
      },
      complete() {},
    },
    console: { log() {} },
    FileManager: {
      local: () => ({
        documentsDirectory: () => "/docs",
        joinPath: (a: string, b: string) => `${a}/${b}`,
        fileExists: (p: string) => files.has(p) || p === "/docs",
        createDirectory() {},
        readString: (p: string) => files.get(p),
        writeString: (p: string, t: string) => files.set(p, t),
        readImage: (p: string) => files.get(p),
        writeImage: (p: string, i: unknown) => files.set(p, i),
      }),
    },
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
  ) => (...values: unknown[]) => Promise<void>;
  const names = Object.keys(globals);
  await new AsyncFunction(...names, source)(...names.map((n) => globals[n]));
  return { node: nodeOf(widget), requested, files };
}

describe("dist/osu-widget.js", () => {
  it("starts with Scriptable's header and a single config line", () => {
    const lines = script.split("\n");
    expect(lines[0]).toBe("// Variables used by Scriptable.");
    expect(lines[2]).toMatch(/^\/\/ icon-color: \w[\w-]*; icon-glyph: [\w-]+;$/);
    expect(script.match(/^const CONFIG_CODE = "";$/gm)).toHaveLength(1);
  });

  it("is a plain script: no imports, exports or Node APIs", () => {
    expect(script).not.toMatch(/^\s*(import|export)\s/m);
    expect(script).not.toMatch(/\brequire\(|process\.|Buffer\b/);
  });

  it("contains no osu! credentials or token handling", () => {
    expect(script).not.toMatch(
      /client_secret|clientSecret|Keychain|oauth\/token|osu\.ppy\.sh\/api/,
    );
  });

  it("renders a widget with a config code pasted into it", async () => {
    const code = encodeConfig(defaultConfig(31_415_926));
    const filled = script.replace('const CONFIG_CODE = "";', `const CONFIG_CODE = "${code}";`);
    const { node, requested, files } = await runScript(filled);
    expect(requested).toEqual([`${API}/v1/users/31415926?mode=osu`]);
    expect(texts(node)).toContain("Example Player");
    expect(texts(node)).toContain("RANK HISTORY");
    expect(files.has("/docs/osu-widget/profile-31415926-osu.json")).toBe(true);
  });

  it("reads the config from the widget's Parameter field", async () => {
    const code = encodeConfig({ ...defaultConfig(31_415_926), mode: "fruits" });
    const { requested } = await runScript(script, code);
    expect(requested[0]).toContain("mode=fruits");
  });

  it("explains a missing config code", async () => {
    const { node } = await runScript(script);
    expect(texts(node).at(-1)).toMatch(/^No config code/);
  });
});
