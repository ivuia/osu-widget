"use client";

import { scriptVersion } from "@owb/widget";
import { useEffect, useState } from "react";
import { SCRIPT_PATH } from "./site";

export type WidgetScript =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly source: string; readonly version: string | null };

/** The site's own path prefix (GitHub Pages serves it under /osu-widget; "/" means none). */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

/** The universal widget script published with the site. */
export function useWidgetScript(): WidgetScript {
  const [state, setState] = useState<WidgetScript>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    fetch(`${BASE_PATH}${SCRIPT_PATH}`, { cache: "no-cache" })
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then((source) => {
        if (!cancelled) setState({ status: "ready", source, version: scriptVersion(source) });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
