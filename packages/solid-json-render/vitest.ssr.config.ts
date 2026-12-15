import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [solid({ ssr: true })],
  // Bundle Shiki's JSON themes rather than passing bare JSON imports to Node.
  ssr: { noExternal: ["@46ki75/ikuma-theme"] },
  test: {
    environment: "node",
    include: ["src/**/*.ssr.spec.tsx"],
  },
});
