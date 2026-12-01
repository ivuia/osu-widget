/** One widget run: read the config, load data, draw. Never throws; failures draw an error widget. */
import {
  DEFAULT_COLORS,
  decodeConfig,
  describeIssues,
  type WidgetConfig,
  type WidgetFamily,
} from "@owb/config";
import { errorLayout, unsupportedLayout } from "../layouts";
import type { Platform, WidgetElement } from "../platform";
import { renderWidget } from "../render";
import { getWidgetSize, layoutFamily } from "../sizes";
import { hashKey, loadImage, loadProfile } from "./data";
import type { Host } from "./host";

export interface RunOptions {
  /** The code embedded in the script; the widget's Parameter field overrides it. */
  readonly configCode: string;
  readonly apiBase: string;
  readonly version: string;
}

export interface RunResult {
  readonly widget: WidgetElement;
  /** The size to preview in the app; null when there is nothing sensible to present. */
  readonly family: WidgetFamily | null;
}

/** How soon to try again after a failure or while showing cached data. */
export const RETRY_MINUTES = 15;

class UserError extends Error {}

function configFrom(host: Host, options: RunOptions): WidgetConfig {
  const code = host.widgetParameter?.trim() || options.configCode.trim();
  if (!code) {
    throw new UserError(
      "No config code. Create one on the osu-widget website and paste it into the script.",
    );
  }
  const decoded = decodeConfig(code);
  if (!decoded.ok) throw new UserError(`Config code: ${describeIssues(decoded.issues)}`);
  return decoded.value;
}

function minutesFrom(now: number, minutes: number): Date {
  return new Date(now + minutes * 60_000);
}

export async function runWidget(host: Host, P: Platform, options: RunOptions): Promise<RunResult> {
  let config: WidgetConfig | null = null;
  try {
    config = configFrom(host, options);
    const family = layoutFamily(host.runsInWidget ? host.widgetFamily : config.family);
    if (!family) {
      return { widget: unsupportedLayout({ P, C: config.colors }), family: null };
    }
    if (!/^https:\/\//.test(options.apiBase)) {
      throw new UserError("This script has no widget server configured.");
    }

    const { profile, stale } = await loadProfile(
      host,
      options.apiBase,
      options.version,
      config.userId,
      config.mode,
    );
    const avatar = await loadImage(host, `avatar-${profile.id}`, profile.avatarUrl);
    const bg = config.background;
    const bgUrl = bg.kind === "cover" ? profile.coverUrl : bg.kind === "image" ? bg.imageUrl : null;
    const backgroundImage = bgUrl ? await loadImage(host, `bg-${hashKey(bgUrl)}`, bgUrl) : null;

    const widget = renderWidget(P, {
      profile,
      avatar,
      backgroundImage,
      family,
      size: getWidgetSize(family, host.screenSize(), config.sizeOverrides),
      config,
    });
    const minutes = stale ? Math.min(RETRY_MINUTES, config.refreshMinutes) : config.refreshMinutes;
    widget.refreshAfterDate = minutesFrom(host.now(), minutes);
    return { widget, family };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    host.log(`Widget error: ${message}`);
    const widget = errorLayout(
      { P, C: config?.colors ?? DEFAULT_COLORS },
      message || "Unknown error",
    );
    widget.refreshAfterDate = minutesFrom(host.now(), RETRY_MINUTES);
    return { widget, family: config?.family ?? "medium" };
  }
}
