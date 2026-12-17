import solid from "@solidjs/vite-plugin";
import { playwright } from "@vitest/browser-playwright";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";
import { coverage } from "./vitest.coverage.ts";

export default defineConfig({
  plugins: [solid()],
  // Solid's plugin excludes linked JSX packages from the initial dependency scan.
  optimizeDeps: {
    entries: ["src/**/*.browser.spec.tsx", "../solid/lib-solid/index.js"],
    include: ["@json-render/core/store-utils"],
  },
  test: {
    reporters: testReporters(configDefaults.reporters, "browser"),
    coverage: { ...coverage, reportsDirectory: "coverage/browser" },
    include: ["src/**/*.browser.spec.tsx"],
    setupFiles: ["./vitest.setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
});
