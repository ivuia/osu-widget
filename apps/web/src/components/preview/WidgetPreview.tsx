"use client";

/**
 * Turns a widget preview tree into HTML. Layout rules follow Scriptable: stacks are horizontal
 * and top-aligned unless told otherwise, a size of 0 is automatic, spacers without a length
 * take the free space, and single-line texts shrink down to their minimum scale before they
 * are cut off.
 */
import {
  cssColor,
  type PreviewChild,
  type PreviewDrawing,
  type PreviewGradient,
  type PreviewImageElement,
  type PreviewStack,
  type PreviewText,
  type PreviewWidget,
} from "@owb/widget";
import { type CSSProperties, useEffect, useLayoutEffect, useRef } from "react";
import { bitmapSources, loadImages, replay } from "./draw";
import { SYSTEM_FONT } from "./font";

/** iPadOS rounds widgets; about 22pt at these sizes. */
const CORNER_RADIUS = 22;
/** WidgetKit's default content margin when a widget sets no padding. */
const DEFAULT_PADDING = 16;

function gradientCss(g: PreviewGradient, width: number, height: number): string {
  // A gradient along the start → end line in the widget's own coordinates, like SwiftUI.
  const dx = (g.endPoint.x - g.startPoint.x) * width;
  const dy = (g.endPoint.y - g.startPoint.y) * height;
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const stops = g.colors.map((c, i) => `${cssColor(c)} ${(g.locations[i] ?? 0) * 100}%`);
  return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

function DrawingCanvas({
  drawing,
  width,
  height,
  className,
  style,
}: {
  drawing: PreviewDrawing;
  width: number;
  height: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;
    const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    loadImages(bitmapSources(drawing)).then((images) => {
      const ctx = canvas.getContext("2d");
      if (cancelled || !ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(
        (scale * width) / drawing.size.width || scale,
        (scale * height) / drawing.size.height || scale,
      );
      replay(ctx, drawing, images);
    });
    return () => {
      cancelled = true;
    };
  }, [drawing, width, height]);
  return (
    <canvas ref={ref} className={className} style={{ width, height, flexShrink: 0, ...style }} />
  );
}

function TextView({ el }: { el: PreviewText }) {
  const ref = useRef<HTMLSpanElement>(null);
  const base = el.font?.size ?? 17;
  const singleLine = el.lineLimit === 1;

  // Scale the font down to fit, no further than minimumScaleFactor (as SwiftUI does).
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.fontSize = `${base}px`;
    if (!singleLine || el.minimumScaleFactor >= 1) return;
    const min = base * el.minimumScaleFactor;
    // Fractional widths: scrollWidth rounds, and half a pixel too wide still shows "…".
    const range = document.createRange();
    range.selectNodeContents(node);
    const textWidth = () => range.getBoundingClientRect().width;
    const boxWidth = () => node.getBoundingClientRect().width;
    const overflows = () => textWidth() > boxWidth() + 0.01;
    if (!overflows()) return;
    // First guess from the ratio, then step down until it really fits (glyphs don't scale
    // perfectly linearly).
    let size = Math.max(min, base * (boxWidth() / textWidth()));
    node.style.fontSize = `${size}px`;
    while (overflows() && size > min) {
      size = Math.max(min, size - 0.25);
      node.style.fontSize = `${size}px`;
    }
  });

  const style: CSSProperties = {
    fontSize: base,
    fontWeight: el.font?.bold ? 700 : 400,
    color: el.textColor ? cssColor(el.textColor) : "#fff",
    lineHeight: 1.2,
    maxWidth: "100%",
    minWidth: 0,
    flexShrink: 1,
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
  if (singleLine) style.whiteSpace = "nowrap";
  else if (el.lineLimit > 1) {
    Object.assign(style, {
      display: "-webkit-box",
      WebkitBoxOrient: "vertical",
      WebkitLineClamp: el.lineLimit,
    });
  }
  return (
    <span ref={ref} style={style}>
      {el.text}
    </span>
  );
}

function ImageView({ el }: { el: PreviewImageElement }) {
  const size = el.imageSize ?? el.image.size;
  if (el.image.kind === "drawing") {
    return (
      <DrawingCanvas
        drawing={el.image}
        width={size.width}
        height={size.height}
        style={{ borderRadius: el.cornerRadius }}
      />
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: static export, remote avatars, no optimizer.
    <img
      src={el.image.src}
      alt=""
      width={size.width}
      height={size.height}
      style={{ borderRadius: el.cornerRadius, objectFit: "contain", flexShrink: 0 }}
    />
  );
}

const ALIGN = { top: "flex-start", center: "center", bottom: "flex-end" } as const;

function StackView({ el }: { el: PreviewStack }) {
  const fixedW = el.size.width > 0;
  const fixedH = el.size.height > 0;
  // A fixed frame centers its content along the stack's axis (SwiftUI .frame), unless a
  // flexible spacer takes the free space.
  const fixedMain = el.direction === "row" ? fixedW : fixedH;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: el.direction,
        justifyContent: fixedMain ? "center" : "flex-start",
        alignItems: el.direction === "row" ? ALIGN[el.align] : "flex-start",
        gap: el.spacing,
        width: fixedW ? el.size.width : undefined,
        height: fixedH ? el.size.height : undefined,
        flexShrink: fixedW || fixedH ? 0 : 1,
        // A stack never grows past the width its parent offers (SwiftUI proposes it).
        maxWidth: fixedW ? undefined : "100%",
        minWidth: 0,
        minHeight: 0,
        borderRadius: el.cornerRadius || undefined,
        background: el.backgroundColor ? cssColor(el.backgroundColor) : undefined,
      }}
    >
      <Children items={el.children} />
    </div>
  );
}

function Children({ items }: { items: readonly PreviewChild[] }) {
  return items.map((child, i) => {
    const key = `${child.kind}-${i}`;
    switch (child.kind) {
      case "stack":
        return <StackView key={key} el={child} />;
      case "text":
        return <TextView key={key} el={child} />;
      case "image":
        return <ImageView key={key} el={child} />;
      case "spacer":
        return (
          <span
            key={key}
            aria-hidden="true"
            style={{
              flex: child.length === null ? "1 1 0" : `0 0 ${child.length}px`,
              minWidth: 0,
              minHeight: 0,
            }}
          />
        );
      default:
        return null;
    }
  });
}

export interface WidgetPreviewProps {
  readonly widget: PreviewWidget;
  readonly width: number;
  readonly height: number;
  /** Display scale; 1 is actual size in CSS pixels per point. */
  readonly scale?: number;
  /** Accessible description of the picture. */
  readonly label: string;
}

export function WidgetPreview({ widget, width, height, scale = 1, label }: WidgetPreviewProps) {
  const [top, leading, bottom, trailing] = widget.padding ?? [
    DEFAULT_PADDING,
    DEFAULT_PADDING,
    DEFAULT_PADDING,
    DEFAULT_PADDING,
  ];
  const background = widget.backgroundGradient
    ? gradientCss(widget.backgroundGradient, width, height)
    : widget.backgroundColor
      ? cssColor(widget.backgroundColor)
      : "#1c1c1e";

  return (
    <div role="img" aria-label={label} style={{ width: width * scale, height: height * scale }}>
      <div
        aria-hidden="true"
        style={{
          position: "relative",
          width,
          height,
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: "top left",
          borderRadius: CORNER_RADIUS,
          overflow: "hidden",
          background,
          fontFamily: SYSTEM_FONT,
          WebkitFontSmoothing: "antialiased",
        }}
      >
        {widget.backgroundImage?.kind === "drawing" && (
          <DrawingCanvas
            drawing={widget.backgroundImage}
            width={width}
            height={height}
            style={{ position: "absolute", inset: 0 }}
          />
        )}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "flex-start",
            gap: widget.spacing,
            width: "100%",
            height: "100%",
            padding: `${top}px ${trailing}px ${bottom}px ${leading}px`,
            boxSizing: "border-box",
          }}
        >
          <Children items={widget.children} />
        </div>
      </div>
    </div>
  );
}
