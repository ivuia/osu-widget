/** Building blocks shared by the layouts, ported from 3.1 call for call. */
import type { BarKey, ChartKey, StatKey } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import { drawBars, drawGraph, gradeItems, monthlySeries, rankSeries, type Series } from "./charts";
import { type Ctx, col } from "./context";
import { fmtAcc } from "./format";
import type { Container, ImageLike, StackElement, TextElement, WidgetElement } from "./platform";
import type { WidgetSize } from "./sizes";
import { heroText, metricText } from "./stats";

export function addText(
  r: Ctx,
  parent: Container,
  value: string,
  size: number,
  tint: string = r.C.text,
  bold = false,
): TextElement {
  const t = parent.addText(String(value));
  t.font = bold ? r.P.Font.boldSystemFont(size) : r.P.Font.systemFont(size);
  t.textColor = col(r, tint);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

export interface BackgroundArt {
  readonly image: ImageLike;
  /** Opacity of the bg1 overlay, 0–1. */
  readonly dim: number;
}

/**
 * The widget with its background and padding. The default (gradient) is the 3.1 background;
 * "solid" uses bg1; an image is drawn aspect-filled under a bg1 overlay.
 */
export function baseWidget(
  r: Ctx,
  pad: number,
  options: { solid?: boolean; art?: BackgroundArt | null; size?: WidgetSize } = {},
): WidgetElement {
  const { P, C } = r;
  const w = new P.ListWidget();
  if (options.art && options.size) {
    w.backgroundImage = drawBackground(r, options.art, options.size);
  } else if (options.solid) {
    w.backgroundColor = col(r, C.bg1);
  } else {
    const g = new P.LinearGradient();
    g.colors = [col(r, C.bg1), col(r, C.bg2)];
    g.locations = [0, 1];
    g.startPoint = new P.Point(0, 0);
    g.endPoint = new P.Point(1, 1);
    w.backgroundGradient = g;
  }
  w.setPadding(pad, pad, pad, pad);
  return w;
}

/** Rectangle that covers `box` with `image`, keeping its aspect ratio and centering the overflow. */
export function aspectFill(
  image: { width: number; height: number },
  box: { w: number; h: number },
): { x: number; y: number; w: number; h: number } {
  const scale = Math.max(box.w / image.width, box.h / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  return { x: (box.w - w) / 2, y: (box.h - h) / 2, w, h };
}

function drawBackground(r: Ctx, art: BackgroundArt, size: WidgetSize): ImageLike {
  const { P, C } = r;
  const ctx = new P.DrawContext();
  ctx.size = new P.Size(size.w, size.h);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  ctx.setFillColor(col(r, C.bg1));
  ctx.fillRect(new P.Rect(0, 0, size.w, size.h));
  const fill = aspectFill(art.image.size, size);
  ctx.drawImageInRect(art.image, new P.Rect(fill.x, fill.y, fill.w, fill.h));
  ctx.setFillColor(col(r, C.bg1, art.dim));
  ctx.fillRect(new P.Rect(0, 0, size.w, size.h));
  return ctx.getImage();
}

/** Fixed-size container that keeps content from overflowing the widget. */
export function frame(r: Ctx, widget: WidgetElement, pad: number, size: WidgetSize) {
  const iw = size.w - pad * 2;
  const ih = size.h - pad * 2;
  const box = widget.addStack();
  box.size = new r.P.Size(iw, ih);
  return { box, iw, ih };
}

export function avatar(r: Ctx, parent: Container, img: ImageLike | null, size: number): void {
  if (img) {
    const el = parent.addImage(img);
    el.imageSize = new r.P.Size(size, size);
    el.cornerRadius = size / 2;
    return;
  }
  const fb = parent.addStack();
  fb.size = new r.P.Size(size, size);
  fb.cornerRadius = size / 2;
  fb.backgroundColor = col(r, r.C.accent);
  fb.centerAlignContent();
  addText(r, fb, "osu!", size * 0.28, r.C.text, true);
}

export function metric(
  r: Ctx,
  parent: Container,
  label: string,
  value: string,
  valueSize: number,
): StackElement {
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 2;
  addText(r, g, label.toUpperCase(), 9, r.C.muted, true);
  addText(r, g, value, valueSize, r.C.text, true);
  return g;
}

export function statMetric(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  key: StatKey,
  valueSize: number,
): void {
  const { label, value } = metricText(p, key);
  metric(r, parent, label, value, valueSize);
}

export function header(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  img: ImageLike | null,
  avatarSize: number,
  nameSize = 22,
): void {
  const row = parent.addStack();
  row.centerAlignContent();
  row.spacing = 10;

  avatar(r, row, img, avatarSize);

  const d = row.addStack();
  d.layoutVertically();
  d.spacing = 2;
  addText(r, d, p.username, nameSize, r.C.text, true);
}

/** Two metrics pushed to opposite edges ("Global | Country" in 3.1). Skipped when both are empty. */
export function metricPair(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  start: StatKey | null,
  end: StatKey | null,
  size: number,
  width: number,
): void {
  if (!start && !end) return;
  const row = parent.addStack();
  row.size = new r.P.Size(width, 0);
  row.centerAlignContent();
  if (start) statMetric(r, row, p, start, size);
  row.addSpacer();
  if (end) statMetric(r, row, p, end, size);
}

/** Big accent value with a caption (the 3.1 "pp block"). */
export function hero(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  key: StatKey | null,
  size: number,
) {
  if (!key) return;
  const { value, caption } = heroText(p, key);
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 0;
  addText(r, g, value, size, r.C.accent, true);
  addText(r, g, caption, 9, r.C.muted, true);
}

export function addSeriesChart(
  r: Ctx,
  parent: Container,
  series: Series | null,
  width: number,
  height: number,
): void {
  if (!series) {
    addText(r, parent, "History unavailable", 10, r.C.muted);
    return;
  }
  addText(r, parent, series.label, 9, r.C.muted, true);
  parent.addSpacer(4);
  const img = parent.addImage(drawGraph(r, series, width, height));
  img.imageSize = new r.P.Size(width, height);
}

export function addGradeChart(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  width: number,
  height: number,
): void {
  addText(r, parent, "GRADES", 9, r.C.muted, true);
  parent.addSpacer(4);
  const img = parent.addImage(drawBars(r, gradeItems(p.stats.grades), width, height));
  img.imageSize = new r.P.Size(width, height);
}

/**
 * The chart in a slot. `rankFallback` lets an empty rank history show monthly plays instead,
 * as 3.1 did; layouts turn it off when monthly plays already has its own slot.
 */
export function chart(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  key: ChartKey | null,
  width: number,
  height: number,
  rankFallback = true,
): void {
  if (key === "rankHistory") {
    addSeriesChart(r, parent, rankSeries(p, rankFallback), width, height);
  } else if (key === "monthlyPlaycount") {
    addSeriesChart(r, parent, monthlySeries(p), width, height);
  } else if (key === "grades") {
    addGradeChart(r, parent, p, width, height);
  }
}

export function progressBar(r: Ctx, parent: Container, width: number, frac: number): void {
  const f = Math.max(0, Math.min(1, frac));
  const track = parent.addStack();
  track.size = new r.P.Size(width, 4);
  track.cornerRadius = 2;
  track.backgroundColor = col(r, r.C.line);
  const fill = track.addStack();
  fill.size = new r.P.Size(Math.max(2, width * f), 4);
  fill.cornerRadius = 2;
  fill.backgroundColor = col(r, r.C.accent);
}

export function labeledBar(
  r: Ctx,
  parent: Container,
  width: number,
  label: string,
  valueText: string,
  frac: number,
): void {
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 5;
  const top = g.addStack();
  top.size = new r.P.Size(width, 0);
  top.centerAlignContent();
  addText(r, top, label.toUpperCase(), 9, r.C.muted, true);
  top.addSpacer();
  addText(r, top, valueText, 11, r.C.text, true);
  progressBar(r, g, width, frac);
}

export function statBar(
  r: Ctx,
  parent: Container,
  p: WidgetProfile,
  key: BarKey | null,
  width: number,
): void {
  const s = p.stats;
  if (key === "accuracy") {
    labeledBar(r, parent, width, "Accuracy", fmtAcc(s.accuracy), Number(s.accuracy || 0) / 100);
  } else if (key === "level") {
    const label = `Level ${s.level ?? "—"}`;
    const progress = `${s.levelProgress ?? 0}%`;
    labeledBar(r, parent, width, label, progress, Number(s.levelProgress || 0) / 100);
  }
}
