import solid from "@solidjs/vite-plugin";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";
import { coverage } from "./vitest.coverage.ts";

export default defineConfig({
  plugins: [solid({ ssr: true })],
  // Bundle Shiki's JSON themes rather than passing bare JSON imports to Node.
  ssr: { noExternal: ["@46ki75/ikuma-theme"] },
  test: {
    reporters: testReporters(configDefaults.reporters, "ssr"),
    coverage: { ...coverage, reportsDirectory: "coverage/ssr" },
    environment: "node",
    include: ["src/**/*.ssr.spec.tsx"],
  },
});
