/**
 * A Platform for the website preview. Instead of drawing, every call builds a plain tree of
 * widgets, stacks, texts, images and spacers, plus a list of drawing operations for each
 * DrawContext. The website turns the tree into HTML and replays drawings on <canvas>.
 *
 * Defaults follow https://scriptable.app/docs/: stacks lay out horizontally and top-aligned,
 * a zero size means "automatic", texts have no line limit and don't scale down unless told to.
 */
import type { Platform } from "../platform";

export interface PreviewColor {
  readonly hex: string;
  readonly alpha: number;
}

export interface PreviewFont {
  readonly size: number;
  readonly bold: boolean;
}

export interface PreviewSize {
  readonly width: number;
  readonly height: number;
}

/** A downloaded image (avatar, cover) shown by URL. */
export interface PreviewBitmap {
  readonly kind: "bitmap";
  readonly src: string;
  readonly size: PreviewSize;
}

export type PathCommand =
  | readonly ["M", number, number]
  | readonly ["L", number, number]
  | readonly ["Z"]
  | readonly ["RR", number, number, number, number, number, number];

export interface PreviewRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type DrawOp =
  | { readonly op: "fill"; readonly path: readonly PathCommand[]; readonly color: PreviewColor }
  | {
      readonly op: "stroke";
      readonly path: readonly PathCommand[];
      readonly color: PreviewColor;
      readonly lineWidth: number;
    }
  | { readonly op: "rect"; readonly rect: PreviewRect; readonly color: PreviewColor }
  | {
      readonly op: "text";
      readonly text: string;
      readonly rect: PreviewRect;
      readonly font: PreviewFont;
      readonly color: PreviewColor;
      readonly align: "left" | "center" | "right";
    }
  | { readonly op: "image"; readonly image: PreviewImage; readonly rect: PreviewRect };

/** What a DrawContext produced. */
export interface PreviewDrawing {
  readonly kind: "drawing";
  readonly size: PreviewSize;
  readonly ops: readonly DrawOp[];
}

export type PreviewImage = PreviewBitmap | PreviewDrawing;

const BLACK: PreviewColor = { hex: "#000000", alpha: 1 };

class Color implements PreviewColor {
  readonly alpha: number;
  constructor(
    readonly hex: string,
    alpha?: number,
  ) {
    this.alpha = alpha ?? 1;
  }
}

class Size implements PreviewSize {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}

class Point {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
}

class Rect implements PreviewRect {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly width: number,
    readonly height: number,
  ) {}
}

const Font = {
  systemFont: (size: number): PreviewFont => ({ size, bold: false }),
  boldSystemFont: (size: number): PreviewFont => ({ size, bold: true }),
};

export class PreviewText {
  readonly kind = "text";
  font: PreviewFont | null = null;
  textColor: PreviewColor | null = null;
  lineLimit = 0;
  minimumScaleFactor = 1;
  constructor(readonly text: string) {}
}

export class PreviewImageElement {
  readonly kind = "image";
  imageSize: PreviewSize | null = null;
  cornerRadius = 0;
  constructor(readonly image: PreviewImage) {}
}

export class PreviewSpacer {
  readonly kind = "spacer";
  /** null: flexible. */
  constructor(readonly length: number | null) {}
}

export type PreviewChild = PreviewStack | PreviewText | PreviewImageElement | PreviewSpacer;

abstract class PreviewContainer {
  readonly children: PreviewChild[] = [];

  addStack(): PreviewStack {
    const stack = new PreviewStack();
    this.children.push(stack);
    return stack;
  }

  addText(text: string): PreviewText {
    const el = new PreviewText(text);
    this.children.push(el);
    return el;
  }

  addImage(image: PreviewImage): PreviewImageElement {
    const el = new PreviewImageElement(image);
    this.children.push(el);
    return el;
  }

  addSpacer(length?: number | null): PreviewSpacer {
    const el = new PreviewSpacer(length ?? null);
    this.children.push(el);
    return el;
  }
}

export class PreviewStack extends PreviewContainer {
  readonly kind = "stack";
  /** A dimension of 0 or less is automatic. */
  size: PreviewSize = new Size(0, 0);
  spacing = 0;
  cornerRadius = 0;
  backgroundColor: PreviewColor | null = null;
  direction: "row" | "column" = "row";
  align: "top" | "center" | "bottom" = "top";

  layoutVertically() {
    this.direction = "column";
  }
  layoutHorizontally() {
    this.direction = "row";
  }
  topAlignContent() {
    this.align = "top";
  }
  centerAlignContent() {
    this.align = "center";
  }
  bottomAlignContent() {
    this.align = "bottom";
  }
}

export class PreviewGradient {
  colors: PreviewColor[] = [];
  locations: number[] = [];
  startPoint: { x: number; y: number } = new Point(0, 0);
  endPoint: { x: number; y: number } = new Point(0, 1);
}

export class PreviewWidget extends PreviewContainer {
  readonly kind = "widget";
  backgroundGradient: PreviewGradient | null = null;
  backgroundColor: PreviewColor | null = null;
  backgroundImage: PreviewImage | null = null;
  refreshAfterDate: Date | null = null;
  /** top, leading, bottom, trailing; null: the system default. */
  padding: readonly [number, number, number, number] | null = null;
  spacing = 0;

  setPadding(top: number, leading: number, bottom: number, trailing: number) {
    this.padding = [top, leading, bottom, trailing];
  }
}

class PreviewPath {
  readonly commands: PathCommand[] = [];
  move(p: { x: number; y: number }) {
    this.commands.push(["M", p.x, p.y]);
  }
  addLine(p: { x: number; y: number }) {
    this.commands.push(["L", p.x, p.y]);
  }
  addRoundedRect(r: PreviewRect, cornerWidth: number, cornerHeight: number) {
    this.commands.push(["RR", r.x, r.y, r.width, r.height, cornerWidth, cornerHeight]);
  }
  closeSubpath() {
    this.commands.push(["Z"]);
  }
}

class PreviewDrawContext {
  size: PreviewSize = new Size(0, 0);
  opaque = true;
  respectScreenScale = false;
  private readonly ops: DrawOp[] = [];
  private path: PathCommand[] = [];
  private fillColor: PreviewColor = BLACK;
  private strokeColor: PreviewColor = BLACK;
  private lineWidth = 1;
  private font: PreviewFont = { size: 12, bold: false };
  private textColor: PreviewColor = BLACK;
  private align: "left" | "center" | "right" = "left";

  addPath(path: PreviewPath) {
    this.path.push(...path.commands);
  }
  fillPath() {
    this.ops.push({ op: "fill", path: this.path, color: this.fillColor });
    this.path = [];
  }
  strokePath() {
    const { strokeColor: color, lineWidth } = this;
    this.ops.push({ op: "stroke", path: this.path, color, lineWidth });
    this.path = [];
  }
  fillRect(rect: PreviewRect) {
    this.ops.push({ op: "rect", rect, color: this.fillColor });
  }
  setFillColor(color: PreviewColor) {
    this.fillColor = color;
  }
  setStrokeColor(color: PreviewColor) {
    this.strokeColor = color;
  }
  setLineWidth(width: number) {
    this.lineWidth = width;
  }
  setFont(font: PreviewFont) {
    this.font = font;
  }
  setTextColor(color: PreviewColor) {
    this.textColor = color;
  }
  setTextAlignedLeft() {
    this.align = "left";
  }
  setTextAlignedCenter() {
    this.align = "center";
  }
  setTextAlignedRight() {
    this.align = "right";
  }
  drawTextInRect(text: string, rect: PreviewRect) {
    const { font, textColor: color, align } = this;
    this.ops.push({ op: "text", text, rect, font, color, align });
  }
  drawImageInRect(image: PreviewImage, rect: PreviewRect) {
    this.ops.push({ op: "image", image, rect });
  }
  getImage(): PreviewDrawing {
    return { kind: "drawing", size: this.size, ops: [...this.ops] };
  }
}

export const previewPlatform = {
  ListWidget: PreviewWidget,
  LinearGradient: PreviewGradient,
  Color,
  Size,
  Point,
  Rect,
  Path: PreviewPath,
  DrawContext: PreviewDrawContext,
  Font,
} as unknown as Platform;

/** A downloaded image for the preview. `width`/`height` are its natural size. */
export function previewBitmap(src: string, width: number, height: number): PreviewBitmap {
  return { kind: "bitmap", src, size: { width, height } };
}
