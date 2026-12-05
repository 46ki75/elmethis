import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { colors } from "@elmethis/core/colors";

const theme = await readFile(
  new URL("../dist/neovim/colors/ikuma.lua", import.meta.url),
  "utf8",
);

await test("does not bundle or load a palette table", () => {
  assert.doesNotMatch(theme, /\["(?:primitive|semantic)"\]/);
  assert.doesNotMatch(theme, /\b(?:require|dofile|loadfile)\s*\(/);
});

await test("bakes shared highlight colors into the light and dark variants", () => {
  assert.match(theme, /^if vim\.o\.background == "light" then$/m);
  const modes = ["light", "dark"] as const;
  const sharedHighlights = [
    [
      /\["Normal"\] = \{ fg = "#[\da-f]{6}", bg = "(#[\da-f]{6})" \}/g,
      "surface-base",
    ],
    [
      /\["PmenuSel"\] = \{ fg = "#[\da-f]{6}", bg = "(#[\da-f]{6})" \}/g,
      "primary-weak",
    ],
    [/\["NonText"\] = \{ fg = "(#[\da-f]{6})" \}/g, "neutral-weak"],
  ] as const;
  for (const [pattern, role] of sharedHighlights) {
    assert.deepEqual(
      Array.from(theme.matchAll(pattern), ([, color]) => color),
      modes.map((mode) => colors.semantic[mode][role]),
      role,
    );
  }
});
