/**
 * A Platform that records every call and property write as a tree, so two renderings can be
 * compared exactly. Value types (Size, Point, Rect, Color, Font) serialize to strings; elements
 * (widgets, stacks, texts, paths, draw contexts) to `{ type, ops }` nodes.
 *
 * Also provides the same classes as plain globals for running the legacy 3.1 script.
 */
import type { ImageLike, Platform } from "../platform";

export type Op =
  | readonly ["set", string, unknown]
  | readonly ["call", string, readonly unknown[]]
  | readonly ["call", string, readonly unknown[], RecNode];

export interface RecNode {
  readonly type: string;
  readonly ops: Op[];
}

const NODE = Symbol("node");

const CHILD_TYPES: Readonly<Record<string, string>> = {
  addStack: "Stack",
  addText: "Text",
  addImage: "Image",
  addSpacer: "Spacer",
};

function ser(value: unknown): unknown {
  if (value === null || (typeof value !== "object" && typeof value !== "function")) return value;
  if (value instanceof Date) return `Date(${value.toISOString()})`;
  if (Array.isArray(value)) return value.map(ser);
  const node = (value as { [NODE]?: RecNode })[NODE];
  if (node) return node;
  const json = (value as { toJSON?: () => unknown }).toJSON;
  return typeof json === "function" ? json.call(value) : value;
}

export function nodeOf(value: unknown): RecNode {
  const node = (value as { [NODE]?: RecNode })[NODE];
  if (!node) throw new Error("Not a recorded element.");
  return node;
}

function element(type: string): object {
  const node: RecNode = { type, ops: [] };
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === NODE) return node;
        if (typeof prop === "symbol" || prop === "then" || prop === "toJSON") return undefined;
        if (prop === "getImage") return () => ({ [NODE]: node, size: { width: 0, height: 0 } });
        return (...args: unknown[]) => {
          const childType = CHILD_TYPES[prop];
          if (!childType) {
            node.ops.push(["call", prop, args.map(ser)]);
            return undefined;
          }
          const child = element(childType);
          node.ops.push(["call", prop, args.map(ser), nodeOf(child)]);
          return child;
        };
      },
      set(_target, prop, value) {
        node.ops.push(["set", String(prop), ser(value)]);
        return true;
      },
    },
  );
}

function elementClass(type: string) {
  return class {
    constructor() {
      // biome-ignore lint/correctness/noConstructorReturn: the recorder returns a proxy instance.
      return element(type);
    }
  };
}

class Size {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  toJSON() {
    return `Size(${this.width},${this.height})`;
  }
}

class Point {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
  toJSON() {
    return `Point(${this.x},${this.y})`;
  }
}

class Rect {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly width: number,
    readonly height: number,
  ) {}
  toJSON() {
    return `Rect(${this.x},${this.y},${this.width},${this.height})`;
  }
}

class Color {
  constructor(
    readonly hex: string,
    readonly alpha?: number,
  ) {}
  toJSON() {
    return `Color(${this.hex},${this.alpha})`;
  }
}

const Font = {
  systemFont: (size: number) => ({ toJSON: () => `Font(regular,${size})` }),
  boldSystemFont: (size: number) => ({ toJSON: () => `Font(bold,${size})` }),
};

export function recordingPlatform(): Platform {
  return {
    ListWidget: elementClass("ListWidget"),
    LinearGradient: elementClass("LinearGradient"),
    Path: elementClass("Path"),
    DrawContext: elementClass("DrawContext"),
    Size,
    Point,
    Rect,
    Color,
    Font,
  } as unknown as Platform;
}

/** A stand-in for a downloaded image. */
export function fakeImage(name: string, width = 256, height = 256): ImageLike {
  return { size: new Size(width, height), toJSON: () => `Image(${name})` } as ImageLike;
}

/** Every string passed to addText, in drawing order. */
export function texts(node: RecNode): string[] {
  const out: string[] = [];
  const walk = (n: RecNode) => {
    for (const op of n.ops) {
      if (op[0] === "call" && op[1] === "addText") out.push(String(op[2][0]));
      if (op.length === 4) walk(op[3]);
    }
  };
  walk(node);
  return out;
}

/** Every call with this method name anywhere in the tree (including inside drawn images). */
export function calls(node: RecNode, method: string): (readonly unknown[])[] {
  const out: (readonly unknown[])[] = [];
  const walk = (n: RecNode) => {
    for (const op of n.ops) {
      if (op[0] === "call" && op[1] === method) out.push(op[2]);
      if (op.length === 4) walk(op[3]);
      const args = op[0] === "call" ? op[2] : [op[2]];
      for (const a of args) if (a && typeof a === "object" && "ops" in a) walk(a as RecNode);
    }
  };
  walk(node);
  return out;
}
