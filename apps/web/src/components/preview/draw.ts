/** Replays a widget DrawContext recording on a <canvas>. */
import { cssColor, type PathCommand, type PreviewDrawing, type PreviewImage } from "@owb/widget";
import { SYSTEM_FONT } from "./font";

function toPath(commands: readonly PathCommand[]): Path2D {
  const path = new Path2D();
  for (const c of commands) {
    if (c[0] === "M") path.moveTo(c[1], c[2]);
    else if (c[0] === "L") path.lineTo(c[1], c[2]);
    else if (c[0] === "Z") path.closePath();
    else path.roundRect(c[1], c[2], c[3], c[4], Math.min(c[5], c[6]));
  }
  return path;
}

/** Every downloaded image a drawing uses, including nested drawings. */
export function bitmapSources(image: PreviewImage): string[] {
  if (image.kind === "bitmap") return [image.src];
  return image.ops.flatMap((op) => (op.op === "image" ? bitmapSources(op.image) : []));
}

export function loadImages(sources: readonly string[]): Promise<Map<string, HTMLImageElement>> {
  return Promise.all(
    [...new Set(sources)].map(
      (src) =>
        new Promise<[string, HTMLImageElement] | null>((resolve) => {
          const img = new Image();
          img.decoding = "async";
          img.onload = () => resolve([src, img]);
          img.onerror = () => resolve(null);
          img.src = src;
        }),
    ),
  ).then((pairs) => new Map(pairs.filter((p): p is [string, HTMLImageElement] => p !== null)));
}

export function replay(
  ctx: CanvasRenderingContext2D,
  drawing: PreviewDrawing,
  images: ReadonlyMap<string, HTMLImageElement>,
): void {
  for (const op of drawing.ops) {
    switch (op.op) {
      case "fill":
        ctx.fillStyle = cssColor(op.color);
        ctx.fill(toPath(op.path));
        break;
      case "stroke":
        ctx.strokeStyle = cssColor(op.color);
        ctx.lineWidth = op.lineWidth;
        ctx.stroke(toPath(op.path));
        break;
      case "rect":
        ctx.fillStyle = cssColor(op.color);
        ctx.fillRect(op.rect.x, op.rect.y, op.rect.width, op.rect.height);
        break;
      case "text": {
        ctx.font = `${op.font.bold ? 700 : 400} ${op.font.size}px ${SYSTEM_FONT}`;
        ctx.fillStyle = cssColor(op.color);
        ctx.textAlign = op.align;
        ctx.textBaseline = "top";
        const { x, y, width } = op.rect;
        const at = op.align === "center" ? x + width / 2 : op.align === "right" ? x + width : x;
        ctx.fillText(op.text, at, y, width);
        break;
      }
      case "image": {
        const { x, y, width, height } = op.rect;
        if (op.image.kind === "bitmap") {
          const img = images.get(op.image.src);
          if (img) ctx.drawImage(img, x, y, width, height);
        } else {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(width / op.image.size.width, height / op.image.size.height);
          replay(ctx, op.image, images);
          ctx.restore();
        }
        break;
      }
    }
  }
}
