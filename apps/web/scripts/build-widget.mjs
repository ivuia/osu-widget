// Builds the universal widget script into public/osu-widget.js before `next dev` / `next build`,
// pointed at the same Worker as the website.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaults = JSON.parse(readFileSync(resolve(web, "src/lib/defaults.json"), "utf8"));

execFileSync(
  process.execPath,
  [
    resolve(web, "../../packages/widget/scripts/build.mjs"),
    "--outfile",
    resolve(web, "public/osu-widget.js"),
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      WIDGET_API_BASE_URL:
        process.env.WIDGET_API_BASE_URL ||
        process.env.NEXT_PUBLIC_API_BASE_URL ||
        defaults.apiBaseUrl,
    },
  },
);
