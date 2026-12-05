import { describe, expect, it } from "vitest";
import { computedSrgbToHex } from "./colors";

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
