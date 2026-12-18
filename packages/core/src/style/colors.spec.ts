import { describe, expect, it } from "vitest";
import { colors, computedSrgbToHex } from "./colors";

describe("Notion colors", () => {
  it.each([
    ["gray", "#888888"],
    ["brown", "#a28a82"],
    ["orange", "#cd7557"],
    ["yellow", "#b09a66"],
    ["green", "#659878"],
    ["blue", "#68779f"],
    ["purple", "#8d799f"],
    ["pink", "#b17396"],
    ["red", "#ae6e6e"],
  ] as const)(
    "uses the same %s text and 10% tint in both themes",
    (hue, hex) => {
      for (const palette of Object.values(colors.semantic)) {
        expect(palette[`notion-${hue}`]).toBe(hex);
        expect(palette[`notion-${hue}-surface`]).toBe(`${hex}1a`);
      }
    },
  );
});

describe("computedSrgbToHex", () => {
  it.each([
    ["color(srgb 0.396078 0.596078 0.470588 / 0.1)", "#6598781a"],
    ["color(srgb 1 0.5 0)", "#ff8000"],
    ["color(srgb 1.0001 -0.0001 0 / 0)", "#ff000000"],
    ["rgb(255, 128, 0)", null],
  ])("converts %s to %s", (input, expected) => {
    expect(computedSrgbToHex(input)).toBe(expected);
  });
});
