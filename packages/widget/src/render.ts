/** Entry point for drawing a widget from data. Used by the Scriptable runtime and the preview. */
import type { WidgetConfig, WidgetFamily } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import type { Ctx } from "./context";
import {
  extraLargeLayout,
  type LayoutInput,
  largeLayout,
  mediumLayout,
  smallLayout,
} from "./layouts";
import type { ImageLike, Platform, WidgetElement } from "./platform";
import type { WidgetSize } from "./sizes";

export interface RenderInput {
  readonly profile: WidgetProfile;
  readonly avatar: ImageLike | null;
  /** The cover or custom image, when the background uses one and it loaded. */
  readonly backgroundImage: ImageLike | null;
  readonly family: WidgetFamily;
  readonly size: WidgetSize;
  readonly config: WidgetConfig;
}

const LAYOUTS: Readonly<Record<WidgetFamily, (r: Ctx, input: LayoutInput) => WidgetElement>> = {
  small: smallLayout,
  medium: mediumLayout,
  large: largeLayout,
  extraLarge: extraLargeLayout,
};

export function renderWidget(P: Platform, input: RenderInput): WidgetElement {
  const { config } = input;
  const kind = config.background.kind;
  const usesImage = kind === "cover" || kind === "image";
  return LAYOUTS[input.family](
    { P, C: config.colors },
    {
      profile: input.profile,
      avatar: input.avatar,
      size: input.size,
      slots: config.slots[input.family],
      // A missing image falls back to the gradient.
      solid: kind === "solid",
      art:
        usesImage && input.backgroundImage
          ? { image: input.backgroundImage, dim: config.background.dim / 100 }
          : null,
    },
  );
}
