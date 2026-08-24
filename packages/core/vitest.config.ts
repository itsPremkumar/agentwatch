import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
      all: true,
    },
    server: {
      deps: {
        // Keep node:sqlite and other builtins as real runtime deps (not mocked)
        inline: [/node:sqlite/, /better-sqlite3/],
        moduleDirectories: ["node_modules"],
      },
    },
  },
});
