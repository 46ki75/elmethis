import {
  primitive,
  semanticTokens,
  type PrimitiveToken,
  type SemanticValue,
} from "./token";

export type TokenTheme = "light" | "dark";

const SEMANTIC_PROPERTY_PREFIX = "--elmethis-";
const CSS_VAR_PATTERN = /var\((--elmethis-[a-z0-9-]+)\)/g;
const RELATIVE_ALPHA_PATTERN =
  /^oklch\(from (#[0-9a-f]{3}|#[0-9a-f]{6}|black|white) l c h \/ (\d+(?:\.\d+)?)(%)?\)$/i;

const primitiveValues = new Map<string, string>();

const isPrimitiveToken = (value: unknown): value is PrimitiveToken =>
  typeof value === "object" &&
  value !== null &&
  "property" in value &&
  "value" in value &&
  "ref" in value;

const collectPrimitiveValues = (node: Record<string, unknown>): void => {
  for (const value of Object.values(node)) {
    if (isPrimitiveToken(value)) {
      primitiveValues.set(value.property, value.value);
    } else {
      collectPrimitiveValues(value as Record<string, unknown>);
    }
  }
};

collectPrimitiveValues(primitive);

const semanticTokenMap = new Map<string, SemanticValue>(
  Object.entries(semanticTokens),
);

const withAlpha = (color: string, percentage: number): string => {
  const namedColor =
    color.toLowerCase() === "black"
      ? "#000000"
      : color.toLowerCase() === "white"
        ? "#ffffff"
        : color;
  const compact = namedColor.slice(1).toLowerCase();
  const rgb = compact.length === 3 ? compact.replace(/./g, "$&$&") : compact;

  if (!namedColor.startsWith("#") || rgb.length !== 6) {
    throw new Error(`Cannot apply alpha to unsupported color: ${color}`);
  }
  if (percentage < 0 || percentage > 100) {
    throw new Error(`Alpha percentage is outside 0-100: ${percentage}`);
  }

  const alpha = Math.round((percentage / 100) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${rgb}${alpha}`;
};

/** Resolves core token references and relative alpha for use outside CSS. */
export const resolveSemanticToken = (
  suffix: string,
  theme: TokenTheme,
  resolving: ReadonlySet<string> = new Set(),
): string => {
  if (resolving.has(suffix)) {
    throw new Error(`Circular semantic token reference: ${suffix}`);
  }

  const token = semanticTokenMap.get(suffix);
  if (!token) {
    throw new Error(`Unknown semantic token: ${suffix}`);
  }

  const nextResolving = new Set(resolving).add(suffix);
  const raw = "common" in token ? token.common : token[theme];
  const expanded = raw.replace(CSS_VAR_PATTERN, (_match, property: string) => {
    const primitiveValue = primitiveValues.get(property);
    if (primitiveValue !== undefined) {
      return primitiveValue;
    }

    if (!property.startsWith(SEMANTIC_PROPERTY_PREFIX)) {
      throw new Error(`Unsupported custom property reference: ${property}`);
    }
    return resolveSemanticToken(
      property.slice(SEMANTIC_PROPERTY_PREFIX.length),
      theme,
      nextResolving,
    );
  });
  const relativeAlpha = expanded.match(RELATIVE_ALPHA_PATTERN);

  return relativeAlpha
    ? withAlpha(
        relativeAlpha[1],
        Number(relativeAlpha[2]) * (relativeAlpha[3] === "%" ? 1 : 100),
      )
    : expanded;
};
