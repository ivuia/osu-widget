"use client";

import { Badge, SegmentedControl } from "@haruhimemoe/ui";
import type { WidgetConfig } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import { getWidgetSize, previewBitmap, renderPreview } from "@owb/widget";
import { useMemo, useRef, useState } from "react";
import { useImageSize } from "@/components/preview/useImageSize";
import { useWidth } from "@/components/preview/useWidth";
import { WidgetPreview } from "@/components/preview/WidgetPreview";
import { FAMILY_LABELS } from "./labels";

const SCREENS = {
  "13": { label: '13"', size: { width: 1366, height: 1024 } },
  "11": { label: '11"', size: { width: 1180, height: 820 } },
  mini: { label: "mini", size: { width: 1133, height: 744 } },
} as const;
type ScreenKey = keyof typeof SCREENS;

export function PreviewPanel({
  config,
  profile,
  sample,
}: {
  config: WidgetConfig;
  profile: WidgetProfile;
  /** True while showing the sample player. */
  sample: boolean;
}) {
  const [screen, setScreen] = useState<ScreenKey>("11");
  const [zoom, setZoom] = useState<"fit" | "actual">("fit");
  const box = useRef<HTMLDivElement>(null);
  const boxWidth = useWidth(box);

  const family = config.family;
  const size = getWidgetSize(family, SCREENS[screen].size, config.sizeOverrides);

  const bg = config.background;
  const bgUrl = bg.kind === "cover" ? profile.coverUrl : bg.kind === "image" ? bg.imageUrl : null;
  const bgSize = useImageSize(bgUrl || null);
  const bgW = bgSize?.width ?? 0;
  const bgH = bgSize?.height ?? 0;
  const { w, h } = size;

  // Primitive dependencies only, so canvases redraw only when something visible changed.
  const widget = useMemo(
    () =>
      renderPreview({
        profile,
        // The sample player is fictional: draw the fallback avatar instead of a real person's.
        avatar: !sample && profile.avatarUrl ? previewBitmap(profile.avatarUrl, 256, 256) : null,
        backgroundImage: bgUrl && bgW ? previewBitmap(bgUrl, bgW, bgH) : null,
        family,
        size: { w, h },
        config,
      }),
    [profile, sample, bgUrl, bgW, bgH, family, w, h, config],
  );

  const scale = zoom === "fit" && boxWidth > 0 ? Math.min(1.5, boxWidth / size.w) : 1;

  return (
    <section aria-labelledby="preview-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="preview-heading" className="flex items-center gap-2 font-bold text-c1">
          Preview
          {sample && <Badge tone="muted">sample player</Badge>}
        </h2>
        <div className="flex flex-wrap gap-2">
          <SegmentedControl
            label="iPad screen"
            hideLabel
            size="sm"
            value={screen}
            onChange={setScreen}
            options={(Object.keys(SCREENS) as ScreenKey[]).map((key) => ({
              value: key,
              label: SCREENS[key].label,
            }))}
          />
          <SegmentedControl
            label="Preview size"
            hideLabel
            size="sm"
            value={zoom}
            onChange={setZoom}
            options={[
              { value: "fit", label: "Fit" },
              { value: "actual", label: "Actual size" },
            ]}
          />
        </div>
      </div>
      <div ref={box} className="overflow-x-auto rounded-lg bg-b6 p-4 sm:p-6">
        <WidgetPreview
          widget={widget}
          width={size.w}
          height={size.h}
          scale={zoom === "fit" ? scale * 0.999 : 1}
          label={`Preview of the ${FAMILY_LABELS[family].toLowerCase()} widget for ${profile.username}`}
        />
      </div>
      <p className="text-c4 text-xs">
        {FAMILY_LABELS[family]}, {size.w} × {size.h} points. Drawn by your browser from the widget's
        own layout code; fonts and spacing on the iPad can differ slightly.
      </p>
    </section>
  );
}
