import solid from "@solidjs/vite-plugin";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";

// Solid compiles JSX differently for DOM and server output. Keep SSR specs in
// the unit layer, but transform them separately with the server compiler.
export default defineConfig({
  plugins: [solid({ ssr: true })],
  test: {
    name: "ssr",
    reporters: testReporters(configDefaults.reporters, "ssr"),
    environment: "node",
    include: ["src/**/*.ssr.spec.tsx"],
  },
});
