import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";

// Single Node unit layer (no browser specs). Coverage is uploaded to Codecov
// under the `ag-ui-stub` flag.
export default defineConfig({
  test: {
    reporters: testReporters(configDefaults.reporters, "unit"),
    coverage: {
      provider: "v8",
      // Pin the source set explicitly so untested modules count at 0% rather
      // than vanishing from the denominator (Vitest 4 + v8 behavior).
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.spec.{ts,tsx}",
        "src/index.ts", // re-export barrel
        "src/test-support.ts", // test helpers
        "src/server.ts", // Hono entrypoint — exercised at runtime, not in unit specs
      ],
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
    },
  },
});
