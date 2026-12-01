/**
 * The slice of Scriptable's API the layouts use.
 *
 * Layout code never touches Scriptable globals. It receives a `Platform`: inside Scriptable that
 * is the real classes; in tests (and later the website preview) it is a stand-in with the same
 * shape. The member names and signatures follow https://scriptable.app/docs/.
 */

export interface SizeLike {
  readonly width: number;
  readonly height: number;
}

export interface PointLike {
  readonly x: number;
  readonly y: number;
}

/** Opaque values: layouts create them and pass them back, never read them. */
export type ColorLike = object;
export type FontLike = object;
export type RectLike = object;

export interface ImageLike {
  readonly size: SizeLike;
}

export interface TextElement {
  font: FontLike;
  textColor: ColorLike;
  lineLimit: number;
  minimumScaleFactor: number;
}

export interface ImageElement {
  imageSize: SizeLike;
  cornerRadius: number;
}

export interface Container {
  addStack(): StackElement;
  addText(text: string): TextElement;
  addImage(image: ImageLike): ImageElement;
  addSpacer(length?: number): unknown;
}

export interface StackElement extends Container {
  size: SizeLike;
  spacing: number;
  cornerRadius: number;
  backgroundColor: ColorLike;
  layoutVertically(): void;
  layoutHorizontally(): void;
  centerAlignContent(): void;
}

export interface GradientLike {
  colors: ColorLike[];
  locations: number[];
  startPoint: PointLike;
  endPoint: PointLike;
}

export interface WidgetElement extends Container {
  backgroundGradient: GradientLike;
  backgroundColor: ColorLike;
  backgroundImage: ImageLike;
  refreshAfterDate: Date;
  setPadding(top: number, leading: number, bottom: number, trailing: number): void;
}

export interface PathLike {
  move(point: PointLike): void;
  addLine(point: PointLike): void;
  addRoundedRect(rect: RectLike, cornerWidth: number, cornerHeight: number): void;
  closeSubpath(): void;
}

export interface DrawContextLike {
  size: SizeLike;
  opaque: boolean;
  respectScreenScale: boolean;
  addPath(path: PathLike): void;
  fillPath(): void;
  strokePath(): void;
  fillRect(rect: RectLike): void;
  setFillColor(color: ColorLike): void;
  setStrokeColor(color: ColorLike): void;
  setLineWidth(width: number): void;
  setFont(font: FontLike): void;
  setTextColor(color: ColorLike): void;
  setTextAlignedCenter(): void;
  drawTextInRect(text: string, rect: RectLike): void;
  drawImageInRect(image: ImageLike, rect: RectLike): void;
  getImage(): ImageLike;
}

export interface Platform {
  ListWidget: new () => WidgetElement;
  LinearGradient: new () => GradientLike;
  Color: new (hex: string, alpha?: number) => ColorLike;
  Size: new (width: number, height: number) => SizeLike;
  Point: new (x: number, y: number) => PointLike;
  Rect: new (x: number, y: number, width: number, height: number) => RectLike;
  Path: new () => PathLike;
  DrawContext: new () => DrawContextLike;
  Font: {
    systemFont(size: number): FontLike;
    boldSystemFont(size: number): FontLike;
  };
}
