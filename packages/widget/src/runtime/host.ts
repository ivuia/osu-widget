/**
 * Everything the runtime needs from Scriptable besides drawing: network, files and the widget
 * context. `main.ts` implements it with Scriptable's globals; tests use a fake.
 */
import type { ImageLike } from "../platform";

export interface HttpResponse {
  readonly status: number;
  readonly body: string;
}

export interface Host {
  /** Rejects when the request can't complete (offline, timeout, DNS). */
  fetchText(url: string, headers: Readonly<Record<string, string>>): Promise<HttpResponse>;
  /** Rejects when the image can't be downloaded or decoded. */
  fetchImage(url: string): Promise<ImageLike>;
  /** Small files in the widget's own folder. Names are plain file names. */
  readonly files: {
    readText(name: string): string | null;
    writeText(name: string, text: string): void;
    readImage(name: string): ImageLike | null;
    writeImage(name: string, image: ImageLike): void;
  };
  /** The text in the widget's Parameter field, if any. */
  readonly widgetParameter: string | null;
  readonly runsInWidget: boolean;
  /** Scriptable's `config.widgetFamily`. */
  readonly widgetFamily: string | null;
  screenSize(): { width: number; height: number };
  now(): number;
  log(message: string): void;
}
