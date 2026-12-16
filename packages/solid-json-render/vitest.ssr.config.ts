import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

import { coverage } from "./vitest.coverage";

export default defineConfig({
  plugins: [solid({ ssr: true })],
  // Bundle Shiki's JSON themes rather than passing bare JSON imports to Node.
  ssr: { noExternal: ["@46ki75/ikuma-theme"] },
  test: {
    coverage: { ...coverage, reportsDirectory: "coverage/ssr" },
    environment: "node",
    include: ["src/**/*.ssr.spec.tsx"],
  },
});
