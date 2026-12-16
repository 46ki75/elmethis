import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.spec.ts", "src/index.ts"],
      reporter: [
        "text",
        "html",
        ["lcovonly", { projectRoot: resolve(import.meta.dirname, "../..") }],
      ],
    },
  },
});
