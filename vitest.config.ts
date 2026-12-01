import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // apps/web's tsconfig keeps JSX for Next ("preserve"); tests compile it themselves.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    // apps/web's "@/…" path alias (not to be confused with @scoped packages).
    alias: [
      { find: /^@\//, replacement: fileURLToPath(new URL("./apps/web/src/", import.meta.url)) },
    ],
  },
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts", "legacy/*.test.ts"],
    environment: "node",
  },
});
