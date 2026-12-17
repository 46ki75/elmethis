import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";

export default defineConfig({
  test: {
    reporters: testReporters(configDefaults.reporters, "unit"),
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
