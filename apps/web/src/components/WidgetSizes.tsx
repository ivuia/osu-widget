"use client";

import { defaultConfig, WIDGET_FAMILIES, type WidgetFamily } from "@owb/config";
import { sampleProfile } from "@owb/osu";
import { IPAD_SIZES, renderPreview } from "@owb/widget";
import { useMemo, useRef } from "react";
import { useWidth } from "@/components/preview/useWidth";
import { WidgetPreview } from "@/components/preview/WidgetPreview";

const NAMES: Record<WidgetFamily, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  extraLarge: "Extra large",
};

/** Largest drawing scale, and the starting one before the page is measured. */
const MAX_SCALE = 0.6;
/** 11-inch iPad sizes, in points. */
const sizes = IPAD_SIZES.medium;

/** The four widget sizes, drawn to scale by the real widget layouts with a sample player. */
export function WidgetSizes() {
  const list = useRef<HTMLUListElement>(null);
  const width = useWidth(list);
  // The extra large widget is the widest: shrink everything until it fits.
  const scale = width > 0 ? Math.min(MAX_SCALE, width / sizes.extraLarge.w) : MAX_SCALE;

  const widgets = useMemo(() => {
    const profile = sampleProfile();
    const config = defaultConfig(profile.id);
    return WIDGET_FAMILIES.map((family) => ({
      family,
      tree: renderPreview({
        profile,
        avatar: null,
        backgroundImage: null,
        family,
        size: sizes[family],
        config,
      }),
    }));
  }, []);

  return (
    <figure className="flex flex-col gap-3">
      <ul ref={list} className="flex flex-wrap items-end gap-x-4 gap-y-5">
        {widgets.map(({ family, tree }) => {
          const { w, h } = sizes[family];
          return (
            <li key={family} className="flex flex-col gap-2">
              <WidgetPreview
                widget={tree}
                width={w}
                height={h}
                scale={scale}
                label={`${NAMES[family]} widget with a sample player`}
              />
              <span className="flex gap-2 text-xs">
                <span className="font-bold text-c1">{NAMES[family]}</span>
                <span className="text-c4 tabular-nums">
                  {w} × {h}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <figcaption className="text-c4 text-xs">
        A sample player, to scale, in points on an 11-inch iPad. The widget sizes itself for 13-inch
        and mini screens too.
      </figcaption>
    </figure>
  );
}
