import { DEFAULT_COLORS, defaultConfig, WIDGET_FAMILIES } from "@owb/config";
import { sampleProfile } from "@owb/osu";
import { describe, expect, it } from "vitest";
import { renderWidget } from "../render";
import { getWidgetSize } from "../sizes";
import { fakeImage, nodeOf, type RecNode, recordingPlatform, texts } from "../testing/recorder";
import { cssColor, renderErrorPreview, renderPreview } from ".";
import {
  type PreviewChild,
  type PreviewDrawing,
  PreviewImageElement,
  PreviewStack,
  PreviewText,
  type PreviewWidget,
  previewBitmap,
} from "./platform";

const PROFILE = sampleProfile();
const SCREEN = { width: 1180, height: 820 };

function input(family: (typeof WIDGET_FAMILIES)[number]) {
  return {
    profile: PROFILE,
    avatar: previewBitmap("https://a.ppy.sh/1", 256, 256),
    backgroundImage: null,
    family,
    size: getWidgetSize(family, SCREEN),
    config: defaultConfig(PROFILE.id),
  };
}

function previewTexts(node: PreviewWidget | PreviewChild): string[] {
  if (node instanceof PreviewText) return [node.text];
  if ("children" in node) return node.children.flatMap(previewTexts);
  return [];
}

/** Count of stacks, texts, images and spacers in a recorded tree vs a preview tree. */
function recordedShape(node: RecNode): string[] {
  const out: string[] = [];
  for (const op of node.ops) {
    if (op.length === 4) {
      out.push(op[3].type);
      if (op[3].type === "Stack") out.push(...recordedShape(op[3]));
    }
  }
  return out;
}

function previewShape(node: PreviewWidget | PreviewStack): string[] {
  return node.children.flatMap((child) => {
    const name = { stack: "Stack", text: "Text", image: "Image", spacer: "Spacer" }[child.kind];
    return child instanceof PreviewStack ? [name, ...previewShape(child)] : [name];
  });
}

describe("preview tree", () => {
  for (const family of WIDGET_FAMILIES) {
    it(`matches the Scriptable rendering for ${family}`, () => {
      const preview = renderPreview(input(family));
      const recorded = nodeOf(
        renderWidget(recordingPlatform(), { ...input(family), avatar: fakeImage("avatar") }),
      );
      expect(previewTexts(preview)).toEqual(texts(recorded));
      expect(previewShape(preview)).toEqual(recordedShape(recorded));
    });
  }

  it("keeps the layout properties", () => {
    const widget = renderPreview(input("medium"));
    expect(widget.padding).toEqual([14, 14, 14, 14]);
    expect(widget.backgroundGradient?.colors.map(cssColor)).toEqual([
      "rgba(33, 28, 43, 1)",
      "rgba(21, 19, 28, 1)",
    ]);
    const frame = widget.children[0] as PreviewStack;
    expect(frame.size).toEqual({ width: 301, height: 127 });
    expect(frame.direction).toBe("row");
    expect(frame.spacing).toBe(14);

    const left = frame.children[0] as PreviewStack;
    expect(left.direction).toBe("column");
    const avatar = left.children[0] as PreviewImageElement;
    expect(avatar).toBeInstanceOf(PreviewImageElement);
    expect(avatar.imageSize).toEqual({ width: 54, height: 54 });
    expect(avatar.cornerRadius).toBe(27);

    const name = left.children[2] as PreviewText;
    expect(name.text).toBe("Example Player");
    expect(name.font).toEqual({ size: 20, bold: true });
    expect(name.lineLimit).toBe(1);
    expect(name.minimumScaleFactor).toBe(0.6);
  });

  it("records graphs as replayable drawing operations", () => {
    const widget = renderPreview(input("medium"));
    const find = (node: PreviewWidget | PreviewChild): PreviewDrawing[] => {
      if (node instanceof PreviewImageElement && node.image.kind === "drawing") return [node.image];
      return "children" in node ? node.children.flatMap(find) : [];
    };
    const [graph] = find(widget);
    expect(graph?.ops.map((op) => op.op)).toEqual(["fill", "stroke"]);
    const fill = graph?.ops[0];
    expect(fill?.op === "fill" && fill.path.at(-1)).toEqual(["Z"]);
    expect(fill?.op === "fill" && fill.color).toEqual({ hex: "#ED4B9B", alpha: 0.14 });
  });

  it("renders the error widget", () => {
    const widget = renderErrorPreview(DEFAULT_COLORS, "Something broke");
    expect(previewTexts(widget)).toEqual(["osu!", "Unable to load profile", "Something broke"]);
  });

  it("converts colors to CSS", () => {
    expect(cssColor({ hex: "#ED4B9B", alpha: 0.5 })).toBe("rgba(237, 75, 155, 0.5)");
    expect(cssColor({ hex: "#fff", alpha: 1 })).toBe("rgba(255, 255, 255, 1)");
  });
});
