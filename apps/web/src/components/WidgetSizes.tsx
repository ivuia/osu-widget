import { WIDGET_FAMILIES, type WidgetFamily } from "@owb/config";
import { IPAD_SIZES } from "@owb/widget";
import type { CSSProperties } from "react";

const NAMES: Record<WidgetFamily, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  extraLarge: "Extra large",
};

/**
 * The four widget sizes drawn to scale (11-inch iPad, in points), from the same size table the
 * widget uses. A unit of 0.6px per point, shrunk to fit narrow screens.
 */
export function WidgetSizes() {
  const sizes = IPAD_SIZES.medium;
  const style = {
    "--u": `min(0.6px, (100vw - 32px) / ${sizes.extraLarge.w})`,
  } as CSSProperties;

  return (
    <figure className="flex flex-col gap-3">
      <ul className="flex flex-wrap items-end gap-4" style={style}>
        {WIDGET_FAMILIES.map((family) => {
          const { w, h } = sizes[family];
          return (
            <li
              key={family}
              className="flex flex-col justify-between rounded-[13px] border border-widget-line bg-linear-to-br from-widget-bg1 to-widget-bg2 p-2.5 sm:p-3"
              style={{ width: `calc(var(--u) * ${w})`, height: `calc(var(--u) * ${h})` }}
            >
              <span className="font-bold text-c1 text-sm">{NAMES[family]}</span>
              <span className="whitespace-nowrap text-c4 text-xs tabular-nums">
                {w} × {h}
              </span>
            </li>
          );
        })}
      </ul>
      <figcaption className="text-c4 text-xs">
        To scale, in points, on an 11-inch iPad. The widget sizes itself for 13-inch and mini
        screens too.
      </figcaption>
    </figure>
  );
}
