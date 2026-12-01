import type { ImageLike } from "../platform";
import type { Host, HttpResponse } from "../runtime/host";

export type Reply = HttpResponse | "offline";

export interface FakeHostOptions {
  widgetParameter?: string | null;
  runsInWidget?: boolean;
  widgetFamily?: string | null;
  screen?: { width: number; height: number };
  /** Answers profile requests. */
  server?: (url: string) => Reply;
  /** Answers image downloads; missing URLs fail. */
  images?: Record<string, ImageLike>;
  /** Shared between runs to test caching. */
  files?: Map<string, string | ImageLike>;
  now?: number;
}

export interface FakeHost extends Host {
  readonly requests: string[];
  readonly imageRequests: string[];
  readonly headers: Record<string, string>[];
  readonly logs: string[];
  readonly store: Map<string, string | ImageLike>;
}

export function fakeHost(options: FakeHostOptions = {}): FakeHost {
  const store = options.files ?? new Map<string, string | ImageLike>();
  const requests: string[] = [];
  const imageRequests: string[] = [];
  const headers: Record<string, string>[] = [];
  const logs: string[] = [];
  return {
    requests,
    imageRequests,
    headers,
    logs,
    store,
    async fetchText(url, h) {
      requests.push(url);
      headers.push({ ...h });
      const reply = options.server?.(url) ?? "offline";
      if (reply === "offline") throw new Error("The Internet connection appears to be offline.");
      return reply;
    },
    async fetchImage(url) {
      imageRequests.push(url);
      const image = options.images?.[url];
      if (!image) throw new Error("image failed");
      return image;
    },
    files: {
      readText: (name) => {
        const value = store.get(name);
        return typeof value === "string" ? value : null;
      },
      writeText: (name, text) => store.set(name, text),
      readImage: (name) => {
        const value = store.get(name);
        return value && typeof value !== "string" ? value : null;
      },
      writeImage: (name, image) => store.set(name, image),
    },
    widgetParameter: options.widgetParameter ?? null,
    runsInWidget: options.runsInWidget ?? true,
    widgetFamily: options.widgetFamily === undefined ? "medium" : options.widgetFamily,
    screenSize: () => options.screen ?? { width: 1180, height: 820 },
    now: () => options.now ?? Date.UTC(2026, 11, 1, 12),
    log: (message) => logs.push(message),
  };
}
