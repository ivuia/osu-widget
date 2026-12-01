import type { Colors } from "@owb/config";
import { errorLayout } from "../layouts";
import { type RenderInput, renderWidget } from "../render";
import { type PreviewWidget, previewPlatform } from "./platform";

export * from "./platform";

/** The widget for `input` as a preview tree. */
export function renderPreview(input: RenderInput): PreviewWidget {
  return renderWidget(previewPlatform, input) as unknown as PreviewWidget;
}

/** The error widget as a preview tree. */
export function renderErrorPreview(colors: Colors, message: string): PreviewWidget {
  return errorLayout({ P: previewPlatform, C: colors }, message) as unknown as PreviewWidget;
}

/** `#RRGGBB` + alpha → CSS rgba(). */
export function cssColor(color: { hex: string; alpha: number }): string {
  const hex = color.hex.replace("#", "");
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${color.alpha})`;
}
