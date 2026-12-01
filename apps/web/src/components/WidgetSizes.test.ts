import { IPAD_SIZES } from "@owb/widget";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WidgetSizes } from "./WidgetSizes";

describe("WidgetSizes", () => {
  const html = renderToStaticMarkup(createElement(WidgetSizes));

  it("draws the four sizes from the widget's own size table, to scale", () => {
    for (const { w, h } of Object.values(IPAD_SIZES.medium)) {
      expect(html).toContain(`width:calc(var(--u) * ${w});height:calc(var(--u) * ${h})`);
      expect(html).toContain(`${w} × ${h}`);
    }
    expect(html.match(/<li /g)).toHaveLength(4);
  });

  it("labels each size", () => {
    for (const name of ["Small", "Medium", "Large", "Extra large"]) expect(html).toContain(name);
  });
});
