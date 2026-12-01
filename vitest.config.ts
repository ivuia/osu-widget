import { defineConfig } from "vitest/config";

export default defineConfig({
  // apps/web's tsconfig keeps JSX for Next ("preserve"); tests compile it themselves.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts", "legacy/*.test.ts"],
    environment: "node",
  },
});
