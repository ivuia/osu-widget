/**
 * Rank history / monthly plays line graph and grade bars. Geometry is computed by pure functions
 * (unit tested); drawing replays the exact 3.1 call sequence on a DrawContext.
 */
import type { GradeCounts, WidgetProfile } from "@owb/osu";
import { type Ctx, col } from "./context";
import { fmt } from "./format";
import type { ImageLike } from "./platform";

export interface Series {
  readonly values: readonly number[];
  readonly label: string;
  /** Draw higher values lower (ranks: smaller is better). */
  readonly reverse: boolean;
}

const RANK_DAYS = 45;

export function monthlySeries(p: WidgetProfile): Series | null {
  const values = p.monthlyPlaycounts.slice(-12).map((m) => m.count);
  return values.length >= 2 ? { values, label: "MONTHLY PLAYS", reverse: false } : null;
}

/** Rank history; with `fallback`, monthly plays when there is no usable history (as 3.1 did). */
export function rankSeries(p: WidgetProfile, fallback: boolean): Series | null {
  if (p.rankHistory.length >= 2) {
    return { values: p.rankHistory.slice(-RANK_DAYS), label: "RANK HISTORY", reverse: true };
  }
  return fallback ? monthlySeries(p) : null;
}

export function graphPoints(
  series: Series,
  width: number,
  height: number,
): { x: number; y: number }[] {
  const v = series.values;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const range = Math.max(max - min, 1);
  const padY = 4;
  return v.map((val, i) => {
    const x = 1 + (i / (v.length - 1)) * (width - 2);
    let n = (val - min) / range;
    if (series.reverse) n = 1 - n;
    return { x, y: height - padY - n * (height - padY * 2) };
  });
}

export function drawGraph(r: Ctx, series: Series, width: number, height: number): ImageLike {
  const { P, C } = r;
  const ctx = new P.DrawContext();
  ctx.size = new P.Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const pts = graphPoints(series, width, height).map((p) => new P.Point(p.x, p.y));
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return ctx.getImage();

  const area = new P.Path();
  area.move(new P.Point(first.x, height));
  for (const p of pts) area.addLine(p);
  area.addLine(new P.Point(last.x, height));
  area.closeSubpath();
  ctx.addPath(area);
  ctx.setFillColor(col(r, C.accent, 0.14));
  ctx.fillPath();

  const line = new P.Path();
  line.move(first);
  for (const p of pts.slice(1)) line.addLine(p);
  ctx.addPath(line);
  ctx.setStrokeColor(col(r, C.accent));
  ctx.setLineWidth(2);
  ctx.strokePath();

  return ctx.getImage();
}

// ---- grade bars ----------------------------------------------------------------------------

export const GRADE_COLORS = {
  ssh: "#D9DDE8",
  ss: "#F5C84B",
  sh: "#C4CCD8",
  s: "#F2A33A",
  a: "#6BCB77",
} as const;

export interface BarItem {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

export function gradeItems(g: GradeCounts): BarItem[] {
  return [
    { label: "SS+", value: g.ssh, color: GRADE_COLORS.ssh },
    { label: "SS", value: g.ss, color: GRADE_COLORS.ss },
    { label: "S+", value: g.sh, color: GRADE_COLORS.sh },
    { label: "S", value: g.s, color: GRADE_COLORS.s },
    { label: "A", value: g.a, color: GRADE_COLORS.a },
  ];
}

export interface BarBox {
  /** Column of this bar: the value is drawn above, the label below, centered in it. */
  readonly slotX: number;
  readonly slotW: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function barGeometry(items: readonly BarItem[], width: number, height: number): BarBox[] {
  const top = 12;
  const bottom = 12;
  const max = Math.max(...items.map((i) => i.value), 1);
  const slot = width / items.length;
  const bw = Math.min(slot * 0.55, 28);
  return items.map((it, idx) => {
    const h = Math.max(2, (it.value / max) * (height - top - bottom));
    return {
      slotX: idx * slot,
      slotW: slot,
      x: idx * slot + (slot - bw) / 2,
      y: height - bottom - h,
      w: bw,
      h,
    };
  });
}

export function drawBars(
  r: Ctx,
  items: readonly BarItem[],
  width: number,
  height: number,
): ImageLike {
  const { P, C } = r;
  const ctx = new P.DrawContext();
  ctx.size = new P.Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  ctx.setFont(P.Font.boldSystemFont(9));
  ctx.setTextAlignedCenter();

  const boxes = barGeometry(items, width, height);
  items.forEach((it, idx) => {
    const b = boxes[idx];
    if (!b) return;
    const p = new P.Path();
    p.addRoundedRect(new P.Rect(b.x, b.y, b.w, b.h), 2, 2);
    ctx.addPath(p);
    ctx.setFillColor(col(r, it.color, 0.9));
    ctx.fillPath();

    ctx.setTextColor(col(r, C.text));
    ctx.drawTextInRect(fmt(it.value), new P.Rect(b.slotX, b.y - 12, b.slotW, 12));
    ctx.setTextColor(col(r, C.muted));
    ctx.drawTextInRect(it.label, new P.Rect(b.slotX, height - 11, b.slotW, 11));
  });

  return ctx.getImage();
}
