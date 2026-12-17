import solid from "@solidjs/vite-plugin";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";
import { coverage } from "./vitest.coverage.ts";

export default defineConfig({
  plugins: [solid()],
  build: {
    target: "es2020",
    lib: {
      entry: {
        index: "src/index.ts",
        schema: "src/schema.ts",
        blocks: "src/blocks.tsx",
      },
      formats: ["es", "cjs"],
      fileName: (format, name) => `${name}.${format === "es" ? "js" : "cjs"}`,
    },
    rollupOptions: {
      external: [
        /^(solid-js|@solidjs\/web|@elmethis\/(json-render|solid)|@json-render\/core|zod)(\/|$)/,
      ],
    },
  },
  test: {
    reporters: testReporters(configDefaults.reporters, "unit"),
    coverage,
    environment: "happy-dom",
    include: ["src/**/*.spec.{ts,tsx}"],
    exclude: ["**/*.ssr.spec.tsx", "**/*.browser.spec.tsx"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
