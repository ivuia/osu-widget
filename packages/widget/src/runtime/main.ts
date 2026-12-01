/**
 * Scriptable entry point, bundled into dist/osu-widget.js.
 *
 * This is the only file that touches Scriptable's globals; they are declared here, in module
 * scope, with just the members used (https://scriptable.app/docs/).
 */
import type { ImageLike, Platform, WidgetElement } from "../platform";
import type { Host } from "./host";
import { runWidget } from "./run";

// Set by the first lines of the generated script (the build banner).
declare const CONFIG_CODE: string;
// Replaced at build time.
declare const __API_BASE__: string;
declare const __VERSION__: string;

declare const args: { readonly widgetParameter: string | null };
declare const config: { readonly runsInWidget: boolean; readonly widgetFamily: string | null };
declare const Device: { screenSize(): { width: number; height: number } };
declare const Script: { setWidget(widget: unknown): void; complete(): void };
declare const console: { log(message: string): void };
declare class Request {
  constructor(url: string);
  headers: Record<string, string>;
  timeoutInterval: number;
  readonly response: { readonly statusCode?: number };
  loadString(): Promise<string>;
  loadImage(): Promise<ImageLike>;
}
declare const FileManager: {
  local(): {
    documentsDirectory(): string;
    joinPath(a: string, b: string): string;
    fileExists(path: string): boolean;
    createDirectory(path: string, intermediate: boolean): void;
    readString(path: string): string;
    writeString(path: string, text: string): void;
    readImage(path: string): ImageLike;
    writeImage(path: string, image: ImageLike): void;
  };
};
declare const ListWidget: Platform["ListWidget"];
declare const LinearGradient: Platform["LinearGradient"];
declare const Color: Platform["Color"];
declare const Size: Platform["Size"];
declare const Point: Platform["Point"];
declare const Rect: Platform["Rect"];
declare const Path: Platform["Path"];
declare const DrawContext: Platform["DrawContext"];
declare const Font: Platform["Font"];

const TIMEOUT_SECONDS = 20;

const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), "osu-widget");
if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
const at = (name: string) => fm.joinPath(dir, name);

const host: Host = {
  async fetchText(url, headers) {
    const req = new Request(url);
    req.headers = { ...headers };
    req.timeoutInterval = TIMEOUT_SECONDS;
    const body = await req.loadString();
    const status = Number(req.response?.statusCode);
    if (!status) throw new Error("No response from the widget server.");
    return { status, body };
  },
  async fetchImage(url) {
    const req = new Request(url);
    req.timeoutInterval = TIMEOUT_SECONDS;
    return req.loadImage();
  },
  files: {
    readText: (name) => (fm.fileExists(at(name)) ? fm.readString(at(name)) : null),
    writeText: (name, text) => fm.writeString(at(name), text),
    readImage: (name) => (fm.fileExists(at(name)) ? fm.readImage(at(name)) : null),
    writeImage: (name, image) => fm.writeImage(at(name), image),
  },
  widgetParameter: args.widgetParameter,
  runsInWidget: config.runsInWidget,
  widgetFamily: config.widgetFamily,
  screenSize: () => Device.screenSize(),
  now: () => Date.now(),
  log: (message) => console.log(message),
};

const platform: Platform = {
  ListWidget,
  LinearGradient,
  Color,
  Size,
  Point,
  Rect,
  Path,
  DrawContext,
  Font,
};

const { widget, family } = await runWidget(host, platform, {
  configCode: typeof CONFIG_CODE === "string" ? CONFIG_CODE : "",
  apiBase: __API_BASE__,
  version: __VERSION__,
});

Script.setWidget(widget);

if (!config.runsInWidget && family) {
  const preview = widget as WidgetElement & {
    presentSmall(): Promise<void>;
    presentMedium(): Promise<void>;
    presentLarge(): Promise<void>;
    presentExtraLarge(): Promise<void>;
  };
  if (family === "small") await preview.presentSmall();
  else if (family === "large") await preview.presentLarge();
  else if (family === "extraLarge") await preview.presentExtraLarge();
  else await preview.presentMedium();
}

Script.complete();
