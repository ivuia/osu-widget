import type { Colors } from "@owb/config";
import type { ColorLike, Platform } from "./platform";

/** What every drawing helper needs: the platform classes and the palette. */
export interface Ctx {
  readonly P: Platform;
  readonly C: Colors;
}

export const col = (r: Ctx, hex: string, a = 1): ColorLike => new r.P.Color(hex, a);
