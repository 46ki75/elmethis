import { primitiveColors } from "./primitive-colors";
import {
  resolveSemanticToken,
  type TokenTheme,
} from "./resolve-semantic-token";
import { semanticTokens } from "./token";

type SemanticColors = {
  readonly [
    Name in keyof typeof semanticTokens as Name extends `color-${infer Role}`
      ? Role
      : never
  ]: string;
};

const resolveSemanticColors = (theme: TokenTheme): SemanticColors =>
  Object.fromEntries(
    Object.keys(semanticTokens)
      .filter((name) => name.startsWith("color-"))
      .map((name) => [
        name.slice("color-".length),
        resolveSemanticToken(name, theme),
      ]),
  ) as SemanticColors;

/**
 * Converts a computed `color(srgb …)` to hex, retaining non-opaque alpha.
 * Use `color-mix(in srgb, <color> 100%, transparent)` to normalize other CSS color formats.
 */
export const computedSrgbToHex = (color: string): string | null => {
  const parts =
    /^color\(srgb ([^\s/()]+) ([^\s/()]+) ([^\s/()]+)(?: \/ ([^\s/()]+))?\)$/.exec(
      color,
    );
  if (!parts) {
    return null;
  }

  const channels = [parts[1], parts[2], parts[3]].map(Number);
  const alpha = Number(parts[4] ?? 1);
  if (alpha !== 1) {
    channels.push(alpha);
  }
  if (!channels.every(Number.isFinite)) {
    return null;
  }

  const hex = channels
    .map((channel) =>
      Math.round(Math.min(1, Math.max(0, channel)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
  return `#${hex}`;
};

/** Core colors as #RRGGBB or #RRGGBBAA, with no CSS variable references. */
export const colors = {
  primitive: primitiveColors,
  semantic: {
    light: resolveSemanticColors("light"),
    dark: resolveSemanticColors("dark"),
  },
} as const;
