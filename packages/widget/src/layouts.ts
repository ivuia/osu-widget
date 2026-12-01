/**
 * The four home screen layouts plus the error and unsupported-size widgets.
 *
 * Each layout is the 3.1 layout with its content read from slots. With the default slots the
 * Scriptable calls are identical to 3.1 (see parity.test.ts); an empty slot leaves its space out.
 */
import { barSlot, chartSlot, type Slots, type StatKey, statSlot } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import {
  addText,
  avatar,
  type BackgroundArt,
  baseWidget,
  chart,
  frame,
  header,
  hero,
  metricPair,
  statBar,
  statMetric,
} from "./components";
import type { Ctx } from "./context";
import type { ImageLike, WidgetElement } from "./platform";
import type { WidgetSize } from "./sizes";
import { bareText, taggedText } from "./stats";

export interface LayoutInput {
  readonly profile: WidgetProfile;
  readonly avatar: ImageLike | null;
  readonly size: WidgetSize;
  readonly slots: Slots;
  readonly solid: boolean;
  readonly art: BackgroundArt | null;
}

function base(r: Ctx, pad: number, input: LayoutInput) {
  return baseWidget(r, pad, { solid: input.solid, art: input.art, size: input.size });
}

// ---- SMALL ---------------------------------------------------------------------------------

export function smallLayout(r: Ctx, input: LayoutInput): WidgetElement {
  const { profile: p, avatar: img, size, slots } = input;
  const pad = 12;
  const w = base(r, pad, input);
  const { box, iw } = frame(r, w, pad, size);

  box.layoutVertically();

  const top = box.addStack();
  top.centerAlignContent();
  top.spacing = 10;
  avatar(r, top, img, 52);
  addText(r, top, p.username, 19, r.C.text, true);

  box.addSpacer(10);

  hero(r, box, p, statSlot(slots, "hero"), 26);

  box.addSpacer();

  const start = statSlot(slots, "footerStart");
  const end = statSlot(slots, "footerEnd");
  if (start || end) {
    const row = box.addStack();
    row.size = new r.P.Size(iw, 0);
    row.centerAlignContent();
    if (start) addText(r, row, bareText(p, start), 14, r.C.text, true);
    row.addSpacer();
    if (end) addText(r, row, bareText(p, end), 11, r.C.muted);
  }

  return w;
}

// ---- MEDIUM --------------------------------------------------------------------------------
// Two columns: avatar, name, hero | metrics, chart, footer

export function mediumLayout(r: Ctx, input: LayoutInput): WidgetElement {
  const { profile: p, avatar: img, size, slots } = input;
  const pad = 14;
  const w = base(r, pad, input);
  const { box, iw, ih } = frame(r, w, pad, size);

  box.layoutHorizontally();
  box.spacing = 14;

  const leftW = Math.round(iw * 0.36);
  const rightW = iw - leftW - 14;

  const left = box.addStack();
  left.size = new r.P.Size(leftW, ih);
  left.layoutVertically();

  avatar(r, left, img, 54);
  left.addSpacer(6);
  addText(r, left, p.username, 20, r.C.text, true);
  left.addSpacer(8);
  hero(r, left, p, statSlot(slots, "hero"), 24);
  left.addSpacer();

  const right = box.addStack();
  right.size = new r.P.Size(rightW, ih);
  right.layoutVertically();

  metricPair(r, right, p, statSlot(slots, "metricStart"), statSlot(slots, "metricEnd"), 17, rightW);
  right.addSpacer(8);

  const chartH = Math.max(36, ih - 74);
  chart(r, right, p, chartSlot(slots, "chart"), rightW, chartH);

  right.addSpacer();

  const start = statSlot(slots, "footerStart");
  const end = statSlot(slots, "footerEnd");
  if (start || end) {
    const footer = right.addStack();
    footer.size = new r.P.Size(rightW, 0);
    footer.centerAlignContent();
    if (start) addText(r, footer, taggedText(p, start), 10, r.C.muted, true);
    footer.addSpacer();
    if (end) addText(r, footer, taggedText(p, end), 10, r.C.muted);
  }

  return w;
}

// ---- LARGE ---------------------------------------------------------------------------------

export function largeLayout(r: Ctx, input: LayoutInput): WidgetElement {
  const { profile: p, avatar: img, size, slots } = input;
  const pad = 16;
  const w = base(r, pad, input);
  const { box, iw, ih } = frame(r, w, pad, size);

  box.layoutVertically();

  header(r, box, p, img, 64);

  box.addSpacer(14);

  hero(r, box, p, statSlot(slots, "hero"), 30);

  box.addSpacer(12);
  metricPair(r, box, p, statSlot(slots, "metricStart"), statSlot(slots, "metricEnd"), 20, iw);

  box.addSpacer(14);

  const chartH = Math.max(40, ih - 262);
  chart(r, box, p, chartSlot(slots, "chart"), iw, chartH);

  box.addSpacer(10);

  metricPair(r, box, p, statSlot(slots, "rowStart"), statSlot(slots, "rowEnd"), 16, iw);

  return w;
}

// ---- EXTRA LARGE ---------------------------------------------------------------------------
// Left: profile, hero, metrics, chart. Right: stats row, two charts, two bars.

export function extraLargeLayout(r: Ctx, input: LayoutInput): WidgetElement {
  const { profile: p, avatar: img, size, slots } = input;
  const pad = 20;
  const gap = 20;
  const w = base(r, pad, input);
  const { box, iw, ih } = frame(r, w, pad, size);

  const chartStart = chartSlot(slots, "chartStart");
  const chartEnd = chartSlot(slots, "chartEnd");
  // 3.1 fell back to monthly plays here too, which drew the same graph twice.
  const rankFallback = chartStart !== "monthlyPlaycount" && chartEnd !== "monthlyPlaycount";

  box.layoutHorizontally();
  box.spacing = gap;

  const leftW = Math.round(iw * 0.34);
  const rightW = iw - leftW - gap;

  // left
  const left = box.addStack();
  left.size = new r.P.Size(leftW, ih);
  left.layoutVertically();

  header(r, left, p, img, 80, 28);
  left.addSpacer(10);
  hero(r, left, p, statSlot(slots, "hero"), 36);
  left.addSpacer(14);
  metricPair(r, left, p, statSlot(slots, "metricStart"), statSlot(slots, "metricEnd"), 22, leftW);
  left.addSpacer(16);
  chart(r, left, p, chartSlot(slots, "chart"), leftW, Math.max(40, ih - 228), rankFallback);

  // right
  const right = box.addStack();
  right.size = new r.P.Size(rightW, ih);
  right.layoutVertically();

  const stats = ["stat1", "stat2", "stat3", "stat4"]
    .map((id) => statSlot(slots, id))
    .filter((key): key is StatKey => key !== null);
  if (stats.length > 0) {
    const row = right.addStack();
    row.size = new r.P.Size(rightW, 0);
    row.centerAlignContent();
    stats.forEach((key, i) => {
      if (i > 0) row.addSpacer();
      statMetric(r, row, p, key, 18);
    });
  }

  right.addSpacer(12);
  right.addSpacer(12);

  const half = Math.floor((rightW - 16) / 2);
  const chartH = Math.max(36, ih - 150);

  const charts = right.addStack();
  charts.size = new r.P.Size(rightW, 0);
  charts.spacing = 16;

  const c1 = charts.addStack();
  c1.layoutVertically();
  chart(r, c1, p, chartStart, half, chartH);

  const c2 = charts.addStack();
  c2.layoutVertically();
  chart(r, c2, p, chartEnd, half, chartH);

  right.addSpacer();
  right.addSpacer(12);

  const barStart = barSlot(slots, "barStart");
  const barEnd = barSlot(slots, "barEnd");
  if (barStart || barEnd) {
    const bars = right.addStack();
    bars.size = new r.P.Size(rightW, 0);
    bars.spacing = 16;
    statBar(r, bars, p, barStart, half);
    statBar(r, bars, p, barEnd, half);
  }

  return w;
}

// ---- ERROR / UNSUPPORTED -------------------------------------------------------------------

export function errorLayout(r: Ctx, message: string): WidgetElement {
  const w = baseWidget(r, 16);
  addText(r, w, "osu!", 24, r.C.accent, true);
  w.addSpacer(10);
  addText(r, w, "Unable to load profile", 14, r.C.text, true);
  w.addSpacer(6);
  const t = addText(r, w, message, 11, r.C.muted);
  t.lineLimit = 4;
  return w;
}

/** Lock Screen and other families without a layout. */
export function unsupportedLayout(r: Ctx): WidgetElement {
  const w = new r.P.ListWidget();
  addText(r, w, "osu!", 14, r.C.accent, true);
  const t = addText(r, w, "Use a Home Screen widget size.", 11, r.C.text);
  t.lineLimit = 2;
  return w;
}
