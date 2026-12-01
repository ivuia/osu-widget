/** Number formatting, unchanged from 3.1. Missing values show as an em dash. */

export const MISSING = "—";

export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined) return MISSING;
  return Number(v).toLocaleString("en-US");
}

export function fmtPP(v: number | null | undefined): string {
  if (v === null || v === undefined) return MISSING;
  return Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

/** `v` is already a percentage (98.45). */
export function fmtAcc(v: number | null | undefined): string {
  if (v === null || v === undefined) return MISSING;
  return `${Number(v).toFixed(2)}%`;
}

/** Whole hours from seconds; 0 or missing play time counts as unknown, as in 3.1. */
export function playHours(seconds: number | null): number | null {
  return seconds ? Math.round(seconds / 3600) : null;
}

export function fmtHours(seconds: number | null): string {
  const hours = playHours(seconds);
  return hours === null ? MISSING : `${fmt(hours)}h`;
}
