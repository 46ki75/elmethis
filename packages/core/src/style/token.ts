import { createColorScale } from "./color-scale";

/**
 * Design tokens for `@elmethis/core` — the single source of truth that the
 * vanilla-extract build (`scripts/build-tokens.ts`) emits to `dist/tokens.css`
 * as `--elmethis-*` custom properties: a primitive layer of concrete values
 * and a semantic layer that references it, themed natively via `light-dark()`.
 */

/** A primitive token knows the custom property that defines it. */
export interface PrimitiveToken {
  /** e.g. `--elmethis-primitive-color-blue-normal-500` */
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
  color: {
    // Muted anchors target 42% of the original OKLCH chroma, holding lightness and hue constant.
    red: createColorScale("#e9dddd", "#ae6e6e", "#291313"),
    "muted-red": createColorScale("#e4dfdf", "#967a7a", "#211817"),
    orange: createColorScale("#ebdfdb", "#b8816e", "#3f251c"),
    "muted-orange": createColorScale("#e6e1df", "#a28a82", "#352a26"),
    yellow: createColorScale("#ebe6db", "#b09a66", "#332b19"),
    "muted-yellow": createColorScale("#e8e6e2", "#a59c87", "#2f2c24"),
    green: createColorScale("#dde9e2", "#659878", "#15281d"),
    "muted-green": createColorScale("#e2e7e4", "#7c9083", "#1e2521"),
    cyan: createColorScale("#dde9e7", "#6091a0", "#203b37"),
    "muted-cyan": createColorScale("#e2e7e6", "#798c92", "#2d3836"),
    blue: createColorScale("#dde2e9", "#68779f", "#242d3e"),
    "muted-blue": createColorScale("#e0e2e5", "#717889", "#292d34"),
    purple: createColorScale("#e3dde9", "#8d799f", "#271836"),
    "muted-purple": createColorScale("#e1dfe4", "#877f8f", "#231d2a"),
    magenta: createColorScale("#eadce4", "#b17396", "#3c1f2f"),
    "muted-magenta": createColorScale("#e4dfe2", "#9b818f", "#32262c"),
    slate: {
      100: "#d7d9e1",
      200: "#b0b5be",
      300: "#949ba7",
      400: "#6c7483",
      500: "#555b67",
      600: "#40444c",
      700: "#393e46",
      800: "#31353a",
      900: "#242629",
    },
    gold: {
      100: "#f7f5f4",
      200: "#efecea",
      300: "#d9d3cc",
      400: "#cabfb2",
      500: "#c6b5a2",
      600: "#bda68b",
      700: "#a68c70",
      800: "#8e7356",
      900: "#6e583f",
    },
  },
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

const primitiveSuffix = (path: readonly string[]): string => {
  const [group, scale, step] = path;
  // Keep the public TypeScript keys while grouping CSS color variants by hue.
  if (group === "color" && path.length === 3) {
    if (scale.startsWith("muted-")) {
      return `color-${scale.slice("muted-".length)}-muted-${step}`;
    }
    if (`muted-${scale}` in PRIMITIVE_VALUES.color) {
      return `color-${scale}-normal-${step}`;
    }
  }
  return path.join("-");
};

const makePrimitive = (
  path: readonly string[],
  value: string,
): PrimitiveToken => {
  const property = `--elmethis-primitive-${primitiveSuffix(path)}`;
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

/** Primitive tokens, addressable as `primitive.color.blue[500]`. */
export const primitive: PrimitiveTree<typeof PRIMITIVE_VALUES> =
  buildPrimitives(PRIMITIVE_VALUES, []);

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

type MutedHue = Extract<keyof typeof color, `muted-${string}`>;

const accentSurface = (hue: MutedHue): SemanticValue =>
  theme(color[hue][100], color[hue][800]);
const displaySurface = (hue: MutedHue): SemanticValue =>
  theme(color[hue][100], color[hue][900]);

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
  "color-accent-link-surface": accentSurface("muted-blue"),
  "color-accent-link": common(color.blue[500]),
  "color-accent-link-visited": common(color.purple[500]),
  "color-accent-link-surface-visited": accentSurface("muted-purple"),

  "color-accent-info": common(color.blue[500]),
  "color-accent-info-surface": accentSurface("muted-blue"),

  "color-accent-success": common(color.green[500]),
  "color-accent-success-surface": accentSurface("muted-green"),

  "color-accent-important": common(color.purple[500]),
  "color-accent-important-surface": accentSurface("muted-purple"),

  "color-accent-warning": common(color.yellow[500]),
  "color-accent-warning-surface": accentSurface("muted-yellow"),

  "color-accent-error": common(color.red[500]),
  "color-accent-error-surface": accentSurface("muted-red"),

  // Surfaces
  "color-divider": theme(color.gold[300], color.slate[800]),
  "color-modal-backdrop": common("oklch(from black l c h / 50%)"),
  "color-surface-sunken": theme(color.gold[300], color.slate[800]),
  "color-surface-base": theme(color.gold[200], color.slate[700]),
  "color-surface-raised": theme(color.gold[100], color.slate[600]),

  // Neutral
  "color-neutral": theme(color.slate[400], color.slate[200]),
  "color-neutral-weak": common(color.slate[300]),
  "color-neutral-strong": theme(color.slate[500], color.slate[100]),

  // Primary
  "color-primary": theme(color.gold[700], color.gold[500]),
  "color-primary-weak": common(color.gold[600]),
  "color-primary-strong": theme(color.gold[800], color.gold[400]),
  "color-primary-hover": common(
    "oklch(from var(--elmethis-color-primary) l c h / 15%)",
  ),
  "color-selection": common(
    "oklch(from var(--elmethis-color-primary) l c h / 25%)",
  ),

  // Display
  "color-display-red": common(color.red[500]),
  "color-display-red-surface": displaySurface("muted-red"),

  "color-display-orange": common(color.orange[500]),
  "color-display-orange-surface": displaySurface("muted-orange"),

  "color-display-yellow": common(color.yellow[500]),
  "color-display-yellow-surface": displaySurface("muted-yellow"),

  "color-display-green": common(color.green[500]),
  "color-display-green-surface": displaySurface("muted-green"),

  "color-display-cyan": common(color.cyan[500]),
  "color-display-cyan-surface": displaySurface("muted-cyan"),

  "color-display-blue": common(color.blue[500]),
  "color-display-blue-surface": displaySurface("muted-blue"),

  "color-display-purple": common(color.purple[500]),
  "color-display-purple-surface": displaySurface("muted-purple"),

  "color-display-magenta": common(color.magenta[500]),
  "color-display-magenta-surface": displaySurface("muted-magenta"),
} satisfies Record<string, SemanticValue>;
