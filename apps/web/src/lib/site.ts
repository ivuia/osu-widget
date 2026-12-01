/** Site-wide constants. Everything here ends up in the public static site. */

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

/** The Worker the website and the widget talk to. Public by design. */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://osu-widget-api.ivuia.workers.dev";
