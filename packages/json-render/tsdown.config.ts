import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", schema: "src/schema.ts" },
  format: ["esm", "cjs"],
  dts: true,
  target: "esnext",
  clean: true,
  onSuccess: "node scripts/emit-schema.mjs",
});
