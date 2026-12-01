import { IPAD_SIZES } from "@owb/widget";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WidgetSizes } from "./WidgetSizes";

describe("WidgetSizes", () => {
  const html = renderToStaticMarkup(createElement(WidgetSizes));

  it("draws the four sizes from the widget's own size table, to scale", () => {
    for (const { w, h } of Object.values(IPAD_SIZES.medium)) {
      expect(html).toContain(`width:${w * 0.6}px;height:${h * 0.6}px`);
      expect(html).toContain(`${w} × ${h}`);
    }
    expect(html.match(/role="img"/g)).toHaveLength(4);
  });

  it("renders the real layouts with the sample player", () => {
    expect(html.match(/Example Player/g)).toHaveLength(4);
    expect(html).toContain("RANK HISTORY");
    expect(html).toContain("GRADES");
  });

  it("labels each size", () => {
    for (const name of ["Small", "Medium", "Large", "Extra large"]) expect(html).toContain(name);
  });
});
