import { describe, expect, it } from "vitest";
import { primitive, primitiveColorScales } from "./token";
import { tokenVars } from "./token-vars";

const CHROMATIC_HUES = [
  "red",
  "orange",
  "yellow",
  "lime",
  "green",
  "cyan",
  "blue",
  "purple",
  "magenta",
] as const;
const DISPLAY_HUES = CHROMATIC_HUES.filter((hue) => hue !== "lime");
const COLOR_STEPS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

describe("primitiveColorScales", () => {
  it("lists muted, base, and vivid in order within each hue", () => {
    expect(primitiveColorScales.map(({ label }) => label)).toEqual([
      ...CHROMATIC_HUES.flatMap((hue) => [
        `${hue} muted`,
        `${hue} base`,
        `${hue} vivid`,
      ]),
      "slate",
      "gold muted",
      "gold",
      "gold vivid",
    ]);
  });
});

describe("tokenVars", () => {
  it("emits primitive leaves verbatim", () => {
    expect(tokenVars["--elmethis-primitive-color-blue-base-500"]).toBe(
      "#68779f",
    );
    expect(tokenVars["--elmethis-primitive-color-gold-200"]).toBe("#efecea");
  });

  it.each(["base", "muted", "vivid"] as const)(
    "emits complete %s scales with separate hue and variant path segments",
    (variant) => {
      for (const hue of CHROMATIC_HUES) {
        for (const step of COLOR_STEPS) {
          const property = `--elmethis-primitive-color-${hue}-${variant}-${step}`;
          const token = primitive.color[hue][variant][step];
          expect(token.property).toBe(property);
          expect(token.value).toMatch(/^#[\da-f]{6}$/);
          expect(tokenVars[property]).toBe(token.value);
        }
      }
    },
  );

  it.each(["muted", "vivid"] as const)(
    "displays and emits a complete gold %s scale alongside the base shades",
    (variant) => {
      const scale = primitiveColorScales.find(
        ({ label }) => label === `gold ${variant}`,
      );
      expect(scale?.steps).toEqual(
        COLOR_STEPS.map((step) => [
          String(step),
          primitive.color.gold[variant][step],
        ]),
      );
      for (const step of COLOR_STEPS) {
        const property = `--elmethis-primitive-color-gold-${variant}-${step}`;
        const token = primitive.color.gold[variant][step];
        expect(token.property).toBe(property);
        expect(tokenVars[property]).toBe(token.value);
        expect(token.value).not.toBe(primitive.color.gold[step].value);
      }
    },
  );

  it("references primitives from common semantic tokens", () => {
    expect(tokenVars["--elmethis-color-accent-link"]).toBe(
      "var(--elmethis-primitive-color-blue-base-500)",
    );
  });

  it("emits themed tokens as light-dark() over primitive references", () => {
    expect(tokenVars["--elmethis-color-neutral-weak"]).toBe(
      "light-dark(var(--elmethis-primitive-color-slate-200), var(--elmethis-primitive-color-slate-400))",
    );
    expect(tokenVars["--elmethis-color-divider"]).toBe(
      "light-dark(var(--elmethis-primitive-color-gold-300), var(--elmethis-primitive-color-slate-800))",
    );
    expect(tokenVars["--elmethis-color-surface-base"]).toBe(
      "light-dark(var(--elmethis-primitive-color-gold-200), var(--elmethis-primitive-color-slate-700))",
    );
  });

  it.each([
    ["accent-link-surface", "blue"],
    ["accent-link-surface-visited", "purple"],
  ])("maps %s to muted %s shades 100 and 800", (suffix, hue) => {
    const primitive = `--elmethis-primitive-color-${hue}-muted`;
    expect(tokenVars[`--elmethis-color-${suffix}`]).toBe(
      `light-dark(var(${primitive}-100), var(${primitive}-800))`,
    );
  });

  it.each([
    ["info", "blue"],
    ["success", "green"],
    ["important", "purple"],
    ["warning", "yellow"],
    ["error", "red"],
  ])(
    "uses %s's opaque foreground as a translucent surface tint",
    (role, hue) => {
      const ref = `var(--elmethis-primitive-color-${hue}-base-500)`;
      expect(tokenVars[`--elmethis-color-accent-${role}`]).toBe(ref);
      expect(tokenVars[`--elmethis-color-accent-${role}-surface`]).toBe(
        `oklch(from ${ref} l c h / 10%)`,
      );
    },
  );

  it.each(DISPLAY_HUES)(
    "maps the %s display surface to muted endpoints",
    (hue) => {
      const primitive = `--elmethis-primitive-color-${hue}-muted`;
      expect(tokenVars[`--elmethis-color-display-${hue}-surface`]).toBe(
        `light-dark(var(${primitive}-100), var(${primitive}-900))`,
      );
    },
  );

  it("prefixes the flat semantic key with --elmethis-", () => {
    expect(tokenVars["--elmethis-color-accent-link-visited"]).toBeDefined();
    expect(tokenVars["--elmethis-stack-gap"]).toBe("2rem");
    expect(tokenVars["--elmethis-box-shadow-small"]).toBe(
      "0 0 1px var(--elmethis-color-box-shadow)",
    );
    expect(tokenVars["--elmethis-box-shadow-medium"]).toBe(
      "0 0 2px var(--elmethis-color-box-shadow)",
    );
    expect(tokenVars["--elmethis-box-shadow-large"]).toBe(
      "0 0 4px var(--elmethis-color-box-shadow)",
    );
  });

  it("emits the font-family stacks (DM Sans / DM Mono primary)", () => {
    // Semantic font tokens reference the primitive layer, like every other.
    expect(tokenVars["--elmethis-font-family-sans"]).toBe(
      "var(--elmethis-primitive-font-family-sans)",
    );
    expect(tokenVars["--elmethis-font-family-monospace"]).toBe(
      "var(--elmethis-primitive-font-family-monospace)",
    );
    // The primitive layer carries the literal stacks.
    expect(tokenVars["--elmethis-primitive-font-family-sans"]).toMatch(
      /^"DM Sans", "Zen Kaku Gothic New",/,
    );
    expect(tokenVars["--elmethis-primitive-font-family-monospace"]).toMatch(
      /^"DM Mono", "Source Code Pro",/,
    );
  });

  it("keeps non-primitive literals (computed oklch) verbatim", () => {
    expect(tokenVars["--elmethis-color-modal-backdrop"]).toBe(
      "oklch(from black l c h / 50%)",
    );
    expect(tokenVars["--elmethis-color-primary-hover"]).toBe(
      "oklch(from var(--elmethis-color-primary) l c h / 15%)",
    );
    expect(tokenVars["--elmethis-color-selection"]).toBe(
      "oklch(from var(--elmethis-color-primary) l c h / 25%)",
    );
  });
});
