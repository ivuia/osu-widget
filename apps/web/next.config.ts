import type { NextConfig } from "next";

// GitHub Pages serves the site under /<repo>; a custom domain or local dev serves it at /.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const config: NextConfig = {
  // Static HTML in out/: no server, API routes or server actions on GitHub Pages.
  output: "export",
  basePath: basePath || undefined,
  // /builder/ → builder/index.html, which GitHub Pages serves without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  // Don't let `next dev` write an AGENTS.md into the app.
  agentRules: false,
  // Workspace packages export TypeScript source.
  transpilePackages: ["@owb/config", "@owb/osu", "@owb/widget"],
};

export default config;
