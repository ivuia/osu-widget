/** Site-wide constants. Everything here ends up in the public static site. */
import defaults from "./defaults.json";

export const SITE = {
  name: "osu-widget",
  description:
    "Build an osu! profile widget for your iPad home screen. Pick your stats, colors and size, then install it with Scriptable.",
  repoUrl: "https://github.com/ivuia/osu-widget",
  issuesUrl: "https://github.com/ivuia/osu-widget/issues",
  scriptableUrl: "https://scriptable.app",
  scriptableAppStoreUrl: "https://apps.apple.com/app/scriptable/id1405459188",
  osuUrl: "https://osu.ppy.sh",
} as const;

/**
 * The Worker the website and the widget script talk to. Public by design. The same default is
 * baked into public/osu-widget.js by scripts/build-widget.mjs, so the two always match.
 */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || defaults.apiBaseUrl;

/** Where the universal widget script is served, relative to the site root. */
export const SCRIPT_PATH = "/osu-widget.js";

/** The name to give the script in Scriptable. */
export const SCRIPT_NAME = "osu-widget";

/** Opens Scriptable on a new, empty script (https://scriptable.app/docs/reference/urlscheme/). */
export const SCRIPTABLE_NEW_SCRIPT_URL = "scriptable:///add";
