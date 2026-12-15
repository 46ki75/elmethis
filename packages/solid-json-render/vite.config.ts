/// <reference types="vitest/config" />
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

import { coverage } from "./vitest.coverage";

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
    coverage,
    environment: "happy-dom",
    include: ["src/**/*.spec.{ts,tsx}"],
    exclude: ["**/*.ssr.spec.tsx", "**/*.browser.spec.tsx"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
