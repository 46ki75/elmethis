import { resolve } from "node:path";
import type { CoverageOptions } from "vitest/node";

export const coverage: CoverageOptions = {
  provider: "v8",
  include: ["src/**/*.{ts,tsx}"],
  exclude: [
    "src/**/*.spec.{ts,tsx}",
    "src/**/*.stories.tsx",
    "src/block-stories/**",
    "src/example.tsx",
    "src/streaming-document.tsx",
    "src/index.ts",
    "src/schema.ts",
  ],
  reporter: [
    "text",
    "html",
    ["lcovonly", { projectRoot: resolve(import.meta.dirname, "../..") }],
  ],
};
