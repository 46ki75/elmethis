import solid from "@solidjs/vite-plugin";
import { configDefaults, defineConfig } from "vitest/config";

import { testReporters } from "../../scripts/vitest-reporters.mts";
import pkg from "./package.json" with { type: "json" };

const { dependencies = {}, peerDependencies = {} } = pkg as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};
const makeRegex = (dependency: string) =>
  dependency === "@elmethis/core"
    ? /^@elmethis\/core(?:\/(?!tokens\.css$).*)?$/
    : new RegExp(
        `^${dependency.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:/.*)?$`,
      );
const externalDependencies = [dependencies, peerDependencies].flatMap(
  (dependencyGroup) => Object.keys(dependencyGroup).map(makeRegex),
);

export default defineConfig({
  plugins: [solid()],
  build: {
    outDir: "./lib",
    target: "es2020",
    // Preserve light-dark(): Lightning CSS's legacy fallback follows only the
    // OS preference and cannot react to an explicit color-scheme switch.
    cssTarget: ["chrome123", "firefox120", "safari17.5"],
    lib: {
      entry: "./src/index.ts",
      formats: ["es", "cjs"],
      cssFileName: "style",
      fileName: (format) => `index.solid.${format === "es" ? "mjs" : "cjs"}`,
    },
    rollupOptions: {
      external: [/^node:.*/, ...externalDependencies],
    },
  },
  test: {
    reporters: testReporters(configDefaults.reporters, "unit"),
    globals: true,
    environment: "happy-dom",
    setupFiles: ["@testing-library/jest-dom/vitest", "./vitest.setup.ts"],
    testTimeout: 20000,
    exclude: [
      "**/*.browser.spec.tsx",
      "**/*.ssr.spec.tsx",
      "**/node_modules/**",
      "**/lib/**",
      "**/lib-solid/**",
      "**/dist/**",
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.spec.{ts,tsx}",
        "src/**/*.browser.spec.tsx",
        "src/**/*.ssr.spec.tsx",
        "src/**/*.stories.tsx",
        "src/index.ts",
      ],
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
    },
  },
});
