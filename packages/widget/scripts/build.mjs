// Bundles the Scriptable runtime into one dependency-free, readable script.
//
//   node scripts/build.mjs [--outfile path]
//
// Environment (first one set wins):
//   WIDGET_API_BASE_URL       Worker URL baked into the script (https://…).
//   NEXT_PUBLIC_API_BASE_URL  The website's Worker URL, so a site build ships a matching script.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const outArg = process.argv.indexOf("--outfile");
const outfile =
  outArg > -1 ? resolve(process.argv[outArg + 1]) : resolve(root, "dist/osu-widget.js");
const apiBase = process.env.WIDGET_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";

if (apiBase && !/^https:\/\/[^\s"'`\\]+$/.test(apiBase)) {
  console.error("WIDGET_API_BASE_URL must be an https URL.");
  process.exit(1);
}
if (!apiBase) {
  console.warn("WIDGET_API_BASE_URL is not set: the script will show a configuration error.");
}

// Scriptable reads the icon from the first three lines. CONFIG_CODE is the one line the website
// fills in; it must stay a single `const CONFIG_CODE = "...";` line.
const banner = [
  "// Variables used by Scriptable.",
  "// These must be at the very top of the file. Do not edit.",
  "// icon-color: pink; icon-glyph: magic;",
  "",
  `// osu-widget ${version}. Not affiliated with osu! or ppy Pty Ltd.`,
  "// Paste your config code from the website between the quotes:",
  'const CONFIG_CODE = "";',
  "",
].join("\n");

await build({
  entryPoints: [resolve(root, "src/runtime/main.ts")],
  outfile,
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  charset: "utf8",
  legalComments: "none",
  minify: false,
  banner: { js: banner },
  define: {
    __API_BASE__: JSON.stringify(apiBase),
    __VERSION__: JSON.stringify(version),
  },
  logLevel: "warning",
});

console.log(`Built ${outfile} (v${version})`);
