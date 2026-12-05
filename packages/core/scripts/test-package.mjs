import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const catalogId =
  "https://46ki75.github.io/elmethis/a2ui/v0_9/notion_block_catalog.json";

const require = createRequire(import.meta.url);

test("exports the resolved palette as ESM, CommonJS, and JSON", async () => {
  const { colors } = await import("@elmethis/core/colors");
  const { primitive } = await import("@elmethis/core/tokens");
  assert.deepEqual(require("@elmethis/core/colors").colors, colors);
  assert.deepEqual(require("@elmethis/core/colors.json"), colors);
  assert.equal(colors.primitive.red?.base?.[500], "#ae6e6e");
  assert.equal(colors.primitive.red?.muted?.[500], "#967a7a");
  assert.equal(colors.primitive.slate[500], "#555b67");
  const extractValues = (tokens) =>
    Object.fromEntries(
      Object.entries(tokens).map(([segment, token]) => {
        assert.doesNotMatch(segment, /-/);
        return [segment, "value" in token ? token.value : extractValues(token)];
      }),
    );
  assert.deepEqual(colors.primitive, extractValues(primitive.color));
  for (const palette of Object.values(colors.semantic)) {
    for (const value of Object.values(palette)) {
      assert.match(value, /^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i);
    }
  }
});

test("packages a Lua table with variants nested under their hue", () => {
  const lua = readFileSync(require.resolve("@elmethis/core/colors.lua"), "utf8");
  assert.match(lua, /^return \{\n[\s\S]+\n\}\n$/);
  const red = lua.split('    ["red"] = {\n')[1]?.split("\n    },")[0];
  assert.ok(red, "expected a red hue table");
  assert.match(red, /\["base"\] = \{[^}]+\["500"\] = "#ae6e6e",/);
  assert.match(red, /\["muted"\] = \{[^}]+\["500"\] = "#967a7a",/);
  assert.match(lua, /\["primary-hover"\] = "#a68c7026",/);
});

// Fresh processes exercise the published entry points, not a test runner's
// module cache or a bundler's tree shaking. Run the package build first.
for (const mode of ["import", "require"]) {
  test(`${mode} exposes the catalog ID without startup warnings`, () => {
    const load =
      mode === "import"
        ? '() => import("@elmethis/core")'
        : '() => require("@elmethis/core")';
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `
          import { createRequire } from "node:module";
          const require = createRequire(import.meta.url);
          const warnings = [];
          const originalWarn = console.warn;
          const captureWarn = (...args) => warnings.push(args.map(String).join(" "));
          console.warn = captureWarn;
          const load = ${load};
          const core = await load();
          const firstImport = warnings.length;
          await load();
          const cachedImport = warnings.length - firstImport;
          const firstWarning = warnings[0] ?? null;
          const preservesLogger = console.warn === captureWarn;
          console.warn("unrelated consumer warning");
          const forwardsWarnings = warnings.at(-1) === "unrelated consumer warning";
          console.warn = originalWarn;
          console.log(JSON.stringify({
            catalogId: core.NOTION_BLOCK_CATALOG_ID,
            firstImport,
            cachedImport,
            firstWarning,
            preservesLogger,
            forwardsWarnings,
          }));
        `,
      ],
      {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        encoding: "utf8",
      },
    );

    assert.deepEqual(JSON.parse(output), {
      catalogId,
      firstImport: 0,
      cachedImport: 0,
      firstWarning: null,
      preservesLogger: true,
      forwardsWarnings: true,
    });
  });
}
