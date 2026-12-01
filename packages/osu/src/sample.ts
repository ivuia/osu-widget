import type { GameMode } from "@owb/config";
import { normalizeUser } from "./normalize";
import type { WidgetProfile } from "./profile";
import { apiUser } from "./testing";

/** A fictional player for previews before an account is picked. */
export function sampleProfile(mode: GameMode = "osu"): WidgetProfile {
  return normalizeUser(apiUser(), mode, new Date("2026-01-01T00:00:00Z"));
}
