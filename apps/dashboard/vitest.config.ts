import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["src/setupTests.ts"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/components/ui/**/*.tsx", "src/lib/**/*.ts", "src/api/client.ts", "src/pages/**/*.tsx"],
      exclude: ["src/**/*.test.ts", "src/**/*.test.tsx", "src/main.tsx", "src/setupTests.ts", "src/vite-env.d.ts"],
      all: true,
    },
    deps: {
      inline: [/react-router-dom/],
    },
  },
});
