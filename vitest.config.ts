import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/index.ts", "src/state-machine.ts"],
      exclude: ["src/**/*.test.ts"],
      all: true,
    },
  },
});
