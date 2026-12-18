import type { ColorScale } from "./color-scale";
import { primitiveColors } from "./primitive-colors";

/**
 * Design tokens for `@elmethis/core` — the single source of truth that the
 * vanilla-extract build (`scripts/build-tokens.ts`) emits to `dist/tokens.css`
 * as `--elmethis-*` custom properties: a primitive layer of concrete values
 * and a semantic layer that references it, themed natively via `light-dark()`.
 */

/** A primitive token knows the custom property that defines it. */
export interface PrimitiveToken {
  /** e.g. `--elmethis-primitive-color-blue-base-500` */
  readonly property: string;
  /** the literal value, e.g. `#68779f` */
  readonly value: string;
  /** a `var(--…)` reference for the semantic layer to consume */
  readonly ref: string;
}

/** A semantic token is either theme-independent or a `light-dark()` pair. */
export type SemanticValue =
  | { readonly common: string }
  | { readonly light: string; readonly dark: string };

// --- Primitive layer -------------------------------------------------------

const PRIMITIVE_VALUES = {
  color: primitiveColors,
  font: {
    family: {
      // English primary is "DM Sans"; Japanese falls through to "Zen Kaku
      // Gothic New" (DM Sans carries no CJK glyphs), then platform sans.
      sans: '"DM Sans", "Zen Kaku Gothic New", -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", Meiryo, sans-serif',
      // English monospace is "DM Mono"; "Zen Kaku Gothic New" covers CJK glyphs
      // in code before the generic fallback (no true JP monospace exists).
      monospace:
        '"DM Mono", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", "Zen Kaku Gothic New", monospace',
    },
  },
} as const;

type PrimitiveTree<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? PrimitiveToken
    : PrimitiveTree<T[K]>;
};

const makePrimitive = (
  path: readonly string[],
  value: string,
): PrimitiveToken => {
  const property = `--elmethis-primitive-${path.join("-")}`;
  return { property, value, ref: `var(${property})` };
};

const buildPrimitives = <T extends Record<string, unknown>>(
  values: T,
  path: readonly string[],
): PrimitiveTree<T> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const next = [...path, key];
    out[key] =
      typeof value === "string"
        ? makePrimitive(next, value)
        : buildPrimitives(value as Record<string, unknown>, next);
  }
  return out as PrimitiveTree<T>;
};

/** Primitive tokens, addressable as `primitive.color.blue.base[500]`. */
export const primitive: PrimitiveTree<typeof PRIMITIVE_VALUES> =
  buildPrimitives(PRIMITIVE_VALUES, []);

type PrimitiveColorScale = {
  readonly label: string;
  readonly steps: readonly (readonly [string, PrimitiveToken])[];
};

const colorVariantRanks = new Map([
  ["muted", 0],
  ["base", 1],
  ["vivid", 2],
]);
const colorVariantRank = (variant: string): number =>
  colorVariantRanks.get(variant) ?? colorVariantRanks.size;

/** Enumerates each hue's shade scales in muted, base, vivid display order. */
export const primitiveColorScales: readonly PrimitiveColorScale[] =
  Object.entries(primitive.color).flatMap(([hue, group]) => {
    const steps: [string, PrimitiveToken][] = [];
    const variants: [variant: string, scale: PrimitiveColorScale][] = [];
    for (const [key, value] of Object.entries(group)) {
      if ("property" in value) {
        steps.push([key, value]);
      } else {
        variants.push([
          key,
          { label: `${hue} ${key}`, steps: Object.entries(value) },
        ]);
      }
    }
    if (steps.length) {
      variants.push(["base", { label: hue, steps }]);
    }
    return variants
      .sort(([a], [b]) => colorVariantRank(a) - colorVariantRank(b))
      .map(([, scale]) => scale);
  });

// --- Semantic layer --------------------------------------------------------

type Ref = string | PrimitiveToken;
const resolve = (ref: Ref): string => (typeof ref === "string" ? ref : ref.ref);

/** A theme-independent semantic value. */
const common = (ref: Ref): SemanticValue => ({ common: resolve(ref) });
/** A native `light-dark()` semantic value. */
const theme = (light: Ref, dark: Ref): SemanticValue => ({
  light: resolve(light),
  dark: resolve(dark),
});

const { color, font } = primitive;

type ColorWithMutedScale = { readonly muted: PrimitiveTree<ColorScale> };

const linkSurface = ({ muted }: ColorWithMutedScale): SemanticValue =>
  theme(muted[100], muted[800]);
const translucentSurface = (foreground: Ref): SemanticValue =>
  common(`oklch(from ${resolve(foreground)} l c h / 10%)`);
const notionSurface = (hue: string): SemanticValue =>
  translucentSurface(`var(--elmethis-color-notion-${hue})`);

/**
 * Semantic tokens, keyed by the full kebab suffix that follows `--elmethis-`
 * (so `"color-accent-info-surface"` emits `--elmethis-color-accent-info-surface`).
 *
 * Flat keys keep a 1:1 mapping to the emitted CSS and sidestep the
 * leaf-vs-group ambiguity a nested tree creates for base/variant pairs — e.g.
 * `color-neutral` coexisting with `color-neutral-weak`. References to the
 * primitive layer are symbolic (`PrimitiveToken.ref`), never resolved values.
 */
export const semanticTokens = {
  /**
   * Vertical rhythm between stacked blocks. Applied as `gap` on an explicit
   * flex-column "stack" container (e.g. each framework's `ElmA2ui` surface,
   * `ElmMarkdown`, and container child slots like Callout/BlockQuote/Toggle/
   * TabPanel) — never as a leading margin on individual leaf components.
   * `gap` only ever applies between items, so there's no first-child case to
   * special-case and no risk of a standalone/nested component floating an
   * unexplained gap above it.
   */
  "stack-gap": common("2rem"),

  "box-shadow-small": common("0 0 1px var(--elmethis-color-box-shadow)"),
  "box-shadow-medium": common("0 0 2px var(--elmethis-color-box-shadow)"),
  "box-shadow-large": common("0 0 4px var(--elmethis-color-box-shadow)"),

  "font-family-sans": common(font.family.sans),
  "font-family-monospace": common(font.family.monospace),

  "color-box-shadow": theme(
    "oklch(from #3e434b l c h / 0.25)",
    color.slate[900],
  ),

  // Accents
  "color-accent-link-surface": linkSurface(color.blue),
  "color-accent-link": common(color.blue.base[500]),
  "color-accent-link-visited": common(color.purple.base[500]),
  "color-accent-link-surface-visited": linkSurface(color.purple),

  "color-accent-info": common(color.blue.base[500]),
  "color-accent-info-surface": translucentSurface(color.blue.base[500]),

  "color-accent-success": common(color.green.base[500]),
  "color-accent-success-surface": translucentSurface(color.green.base[500]),

  "color-accent-important": common(color.purple.base[500]),
  "color-accent-important-surface": translucentSurface(color.purple.base[500]),

  "color-accent-warning": common(color.yellow.base[500]),
  "color-accent-warning-surface": translucentSurface(color.yellow.base[500]),

  "color-accent-error": common(color.red.base[500]),
  "color-accent-error-surface": translucentSurface(color.red.base[500]),

  // Surfaces
  "color-divider": theme(color.gold[300], color.slate[800]),
  "color-modal-backdrop": common("oklch(from black l c h / 50%)"),
  "color-surface-sunken": theme(color.gold[300], color.slate[800]),
  "color-surface-base": theme(color.gold[200], color.slate[700]),
  "color-surface-raised": theme(color.gold[100], color.slate[600]),

  // Neutral
  "color-neutral": theme(color.slate[400], color.slate[200]),
  "color-neutral-weak": theme(color.slate[200], color.slate[400]),
  "color-neutral-strong": theme(color.slate[500], color.slate[100]),

  // Primary
  "color-primary": theme(color.gold[700], color.gold[500]),
  "color-primary-weak": theme(color.gold.muted[700], color.gold.muted[500]),
  "color-primary-strong": theme(color.gold.vivid[700], color.gold.vivid[500]),
  "color-primary-hover": common(
    "oklch(from var(--elmethis-color-primary) l c h / 15%)",
  ),
  "color-selection": common(
    "oklch(from var(--elmethis-color-primary) l c h / 25%)",
  ),

  // Notion rich text
  "color-notion-gray": common("#888888"),
  "color-notion-gray-surface": notionSurface("gray"),

  "color-notion-brown": common(color.orange.muted[500]),
  "color-notion-brown-surface": notionSurface("brown"),

  "color-notion-orange": common(color.orange.vivid[500]),
  "color-notion-orange-surface": notionSurface("orange"),

  "color-notion-yellow": common(color.yellow.base[500]),
  "color-notion-yellow-surface": notionSurface("yellow"),

  "color-notion-green": common(color.green.base[500]),
  "color-notion-green-surface": notionSurface("green"),

  "color-notion-blue": common(color.blue.base[500]),
  "color-notion-blue-surface": notionSurface("blue"),

  "color-notion-purple": common(color.purple.base[500]),
  "color-notion-purple-surface": notionSurface("purple"),

  "color-notion-pink": common(color.magenta.base[500]),
  "color-notion-pink-surface": notionSurface("pink"),

  "color-notion-red": common(color.red.base[500]),
  "color-notion-red-surface": notionSurface("red"),

  // Display
  "color-display-red": common(color.red.base[500]),
  "color-display-red-surface": translucentSurface(color.red.base[500]),

  "color-display-orange": common(color.orange.base[500]),
  "color-display-orange-surface": translucentSurface(color.orange.base[500]),

  "color-display-yellow": common(color.yellow.base[500]),
  "color-display-yellow-surface": translucentSurface(color.yellow.base[500]),

  "color-display-lime": common(color.lime.base[500]),
  "color-display-lime-surface": translucentSurface(color.lime.base[500]),

  "color-display-green": common(color.green.base[500]),
  "color-display-green-surface": translucentSurface(color.green.base[500]),

  "color-display-cyan": common(color.cyan.base[500]),
  "color-display-cyan-surface": translucentSurface(color.cyan.base[500]),

  "color-display-blue": common(color.blue.base[500]),
  "color-display-blue-surface": translucentSurface(color.blue.base[500]),

  "color-display-purple": common(color.purple.base[500]),
  "color-display-purple-surface": translucentSurface(color.purple.base[500]),

  "color-display-magenta": common(color.magenta.base[500]),
  "color-display-magenta-surface": translucentSurface(color.magenta.base[500]),
} satisfies Record<string, SemanticValue>;
