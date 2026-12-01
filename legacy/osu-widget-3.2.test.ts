/**
 * Behavioural tests for the interim legacy/osu-widget-3.2.js script.
 * The script runs unmodified against small fakes of the Scriptable APIs it uses
 * (Keychain, Request, Alert, config) and no-op stand-ins for the drawing APIs.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(new URL("./osu-widget-3.2.js", import.meta.url), "utf8").replace(
  'username: "SEU_USUARIO"',
  'username: "tester"',
);

type Reply = { status: number; body: unknown } | "offline";
type Server = (req: FakeRequest) => Reply;
type FakeRequest = { url: string; method: string; headers: Record<string, string>; body?: string };

interface RunLog {
  texts: string[];
  requests: string[];
  alerts: number;
  completed: boolean;
}

// biome-ignore lint/suspicious/noExplicitAny: a recursive proxy stands in for every drawing API.
function inert(log: RunLog): any {
  // A function declaration (not an arrow) so the proxy is both callable and constructible.
  function target() {}
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === "then") return undefined;
      if (prop === "addText")
        return (text: unknown) => {
          log.texts.push(String(text));
          return inert(log);
        };
      return inert(log);
    },
    set: () => true,
    apply: () => inert(log),
    construct: () => inert(log),
  });
}

interface Scenario {
  keychain?: Record<string, string>;
  runsInWidget?: boolean;
  /** Values typed into the credentials alert, or null to cancel it. */
  typed?: [string, string] | null;
  server: Server;
  patch?: (source: string) => string;
}

async function run(s: Scenario) {
  const log: RunLog = { texts: [], requests: [], alerts: 0, completed: false };
  const kc = new Map(Object.entries(s.keychain ?? {}));

  const Keychain = {
    contains: (k: string) => kc.has(k),
    get: (k: string) => {
      if (!kc.has(k)) throw new Error(`missing ${k}`);
      return kc.get(k);
    },
    set: (k: string, v: string) => kc.set(k, v),
    remove: (k: string) => kc.delete(k),
  };

  class Request implements FakeRequest {
    method = "GET";
    headers: Record<string, string> = {};
    body?: string;
    response?: { statusCode: number };
    constructor(public url: string) {}
    async loadString() {
      log.requests.push(`${this.method} ${this.url.replace("https://osu.ppy.sh", "")}`);
      const reply = s.server(this);
      if (reply === "offline") throw new Error("The Internet connection appears to be offline.");
      this.response = { statusCode: reply.status };
      return JSON.stringify(reply.body);
    }
    async loadImage() {
      return inert(log);
    }
  }

  class Alert {
    fields: string[] = [];
    addTextField(_p: string, v: string) {
      this.fields.push(v);
    }
    addSecureTextField(_p: string, v: string) {
      this.fields.push(v);
    }
    addAction() {}
    addCancelAction() {}
    async presentAlert() {
      log.alerts++;
      if (!s.typed) return -1;
      this.fields = [...s.typed];
      return 0;
    }
    textFieldValue(i: number) {
      return this.fields[i];
    }
  }

  const fileManager = {
    joinPath: (a: string, b: string) => `${a}/${b}`,
    documentsDirectory: () => "/docs",
    fileExists: () => false,
    createDirectory() {},
    writeImage() {},
    readImage() {},
  };

  const globals: Record<string, unknown> = {
    FileManager: { local: () => fileManager },
    Keychain,
    Request,
    Alert,
    config: {
      runsInWidget: s.runsInWidget ?? false,
      widgetFamily: s.runsInWidget ? "extraLarge" : null,
    },
    Device: { screenSize: () => ({ width: 1180, height: 820 }) },
    Script: {
      setWidget() {},
      complete() {
        log.completed = true;
      },
    },
    console: { log() {}, error() {} },
  };
  for (const name of [
    "ListWidget",
    "LinearGradient",
    "Color",
    "Point",
    "Size",
    "Rect",
    "Path",
    "DrawContext",
    "Font",
  ]) {
    globals[name] = inert(log);
  }

  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
  ) => (...values: unknown[]) => Promise<void>;
  const names = Object.keys(globals);
  const source = s.patch ? s.patch(SOURCE) : SOURCE;
  await new AsyncFunction(...names, source)(...names.map((n) => globals[n]));

  const errored = log.texts.includes("Unable to load profile");
  return {
    log,
    kc,
    rendered: !errored && log.texts.includes("tester"),
    error: errored ? log.texts.at(-1) : null,
  };
}

const GOOD = { id: "123", secret: "new-secret" };
const FUTURE = String(Date.now() + 3_600_000);
const SAVED = { osu_widget_client_id: GOOD.id, osu_widget_client_secret: GOOD.secret };

const PROFILE = {
  username: "tester",
  avatar_url: "https://a.ppy.sh/1",
  statistics: {
    pp: 1234.5,
    global_rank: 5000,
    country_rank: 100,
    hit_accuracy: 98.1,
    play_count: 10,
    play_time: 7200,
    maximum_combo: 900,
    level: { current: 100, progress: 50 },
    grade_counts: { ss: 1, ssh: 2, s: 3, sh: 4, a: 5 },
  },
  rank_history: { data: [10, 9, 8] },
  monthly_playcounts: [{ count: 1 }, { count: 2 }],
};

const osu: Server = (req) => {
  if (req.url.endsWith("/oauth/token")) {
    const valid =
      req.body?.includes(`client_id=${GOOD.id}&`) &&
      req.body.includes(`client_secret=${GOOD.secret}&`);
    return valid
      ? { status: 200, body: { access_token: "fresh", expires_in: 86400 } }
      : { status: 401, body: { error: "invalid_client" } };
  }
  return req.headers.Authorization === "Bearer fresh"
    ? { status: 200, body: PROFILE }
    : { status: 401, body: { authentication: "basic" } };
};

describe("legacy widget 3.2", () => {
  it("asks for credentials on the first in-app run, stores them in the Keychain and renders", async () => {
    const r = await run({ typed: [GOOD.id, GOOD.secret], server: osu });
    expect(r.rendered).toBe(true);
    expect(r.log.alerts).toBe(1);
    expect(r.kc.get("osu_widget_client_secret")).toBe(GOOD.secret);
    expect(r.log.completed).toBe(true);
  });

  it("drops the revoked token cached by 3.1", async () => {
    const r = await run({
      keychain: { osu_v3_token: "revoked", osu_v3_expiry: FUTURE, ...SAVED },
      server: osu,
    });
    expect(r.rendered).toBe(true);
    expect(r.kc.has("osu_v3_token")).toBe(false);
    expect(r.log.alerts).toBe(0);
  });

  it("replaces a cached token the API rejects and retries once", async () => {
    const r = await run({
      keychain: { osu_v32_token: "revoked", osu_v32_expiry: FUTURE, ...SAVED },
      runsInWidget: true,
      server: osu,
    });
    expect(r.rendered).toBe(true);
    expect(r.kc.get("osu_v32_token")).toBe("fresh");
    expect(r.log.requests).toEqual([
      "GET /api/v2/users/@tester/osu",
      "POST /oauth/token",
      "GET /api/v2/users/@tester/osu",
    ]);
  });

  it("asks again in the app when the saved secret is rejected", async () => {
    const r = await run({
      keychain: { ...SAVED, osu_widget_client_secret: "old" },
      typed: [GOOD.id, GOOD.secret],
      server: osu,
    });
    expect(r.rendered).toBe(true);
    expect(r.log.alerts).toBe(1);
    expect(r.kc.get("osu_widget_client_secret")).toBe(GOOD.secret);
  });

  it("never shows an alert inside a widget", async () => {
    const rejected = await run({
      keychain: { ...SAVED, osu_widget_client_secret: "old" },
      runsInWidget: true,
      server: osu,
    });
    expect(rejected.log.alerts).toBe(0);
    expect(rejected.error).toContain("recusou");

    const missing = await run({ runsInWidget: true, server: osu });
    expect(missing.log.alerts).toBe(0);
    expect(missing.log.requests).toEqual([]);
    expect(missing.error).toContain("Abra o script");
  });

  it("shows an error widget when the prompt is cancelled", async () => {
    const r = await run({ typed: null, server: osu });
    expect(r.error).toContain("cancelada");
    expect(r.log.completed).toBe(true);
  });

  it("explains an unknown username", async () => {
    const r = await run({
      keychain: SAVED,
      server: (req) =>
        req.url.includes("/users/") ? { status: 404, body: { error: null } } : osu(req),
    });
    expect(r.error).toBe('Usuário "tester" não encontrado (osu).');
  });

  it("survives being offline", async () => {
    const r = await run({ keychain: SAVED, runsInWidget: true, server: () => "offline" });
    expect(r.rendered).toBe(false);
    expect(r.error).toContain("offline");
    expect(r.log.completed).toBe(true);
  });

  it("re-asks once when resetCredentials is true", async () => {
    const r = await run({
      keychain: { osu_v32_token: "fresh", osu_v32_expiry: FUTURE, ...SAVED },
      typed: [GOOD.id, GOOD.secret],
      server: osu,
      patch: (src) => src.replace("resetCredentials: false", "resetCredentials: true"),
    });
    expect(r.rendered).toBe(true);
    expect(r.log.alerts).toBe(1);
  });

  it("contains no credentials", () => {
    expect(SOURCE).not.toMatch(/clientSecret\s*:/);
    expect(SOURCE).not.toMatch(/client_secret=[A-Za-z0-9]{20,}/);
  });
});
