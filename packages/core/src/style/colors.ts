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

/** Core colors as #RRGGBB or #RRGGBBAA, with no CSS variable references. */
export const colors = {
  primitive: primitiveColors,
  semantic: {
    light: resolveSemanticColors("light"),
    dark: resolveSemanticColors("dark"),
  },
} as const;
