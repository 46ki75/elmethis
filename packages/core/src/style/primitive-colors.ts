import { createColorScale } from "./color-scale";

export const primitiveColors = {
  // Muted anchors target 42% of the original OKLCH chroma, holding lightness and hue constant.
  red: {
    base: createColorScale("#e9dddd", "#ae6e6e", "#291313"),
    muted: createColorScale("#e4dfdf", "#967a7a", "#211817"),
  },
  orange: {
    base: createColorScale("#ebdfdb", "#b8816e", "#3f251c"),
    muted: createColorScale("#e6e1df", "#a28a82", "#352a26"),
  },
  yellow: {
    base: createColorScale("#ebe6db", "#b09a66", "#332b19"),
    muted: createColorScale("#e8e6e2", "#a59c87", "#2f2c24"),
  },
  green: {
    base: createColorScale("#dde9e2", "#659878", "#15281d"),
    muted: createColorScale("#e2e7e4", "#7c9083", "#1e2521"),
  },
  cyan: {
    base: createColorScale("#dde9e7", "#6091a0", "#203b37"),
    muted: createColorScale("#e2e7e6", "#798c92", "#2d3836"),
  },
  blue: {
    base: createColorScale("#dde2e9", "#68779f", "#242d3e"),
    muted: createColorScale("#e0e2e5", "#717889", "#292d34"),
  },
  purple: {
    base: createColorScale("#e3dde9", "#8d799f", "#271836"),
    muted: createColorScale("#e1dfe4", "#877f8f", "#231d2a"),
  },
  magenta: {
    base: createColorScale("#eadce4", "#b17396", "#3c1f2f"),
    muted: createColorScale("#e4dfe2", "#9b818f", "#32262c"),
  },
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
} as const;
