import { createColorScale } from "./color-scale";

export const primitiveColors = {
  // Muted and vivid anchors target 42% and 160% of base OKLCH chroma,
  // respectively, holding lightness and hue constant before sRGB rounding.
  red: {
    base: createColorScale("#e9dddd", "#ae6e6e", "#291313"),
    muted: createColorScale("#e4dfdf", "#967a7a", "#211817"),
    vivid: createColorScale("#eedbdb", "#c45e61", "#300d0e"),
  },
  orange: {
    base: createColorScale("#ebdfdb", "#b8816e", "#3f251c"),
    muted: createColorScale("#e6e1df", "#a28a82", "#352a26"),
    vivid: createColorScale("#f0ddd7", "#cd7557", "#481f10"),
  },
  yellow: {
    base: createColorScale("#ebe6db", "#b09a66", "#332b19"),
    muted: createColorScale("#e8e6e2", "#a59c87", "#2f2c24"),
    vivid: createColorScale("#eee6d4", "#bc9738", "#372a09"),
  },
  lime: {
    base: createColorScale("#e2ebd6", "#86a25a", "#222a14"),
    muted: createColorScale("#e5e9e0", "#8f9c7f", "#25281f"),
    vivid: createColorScale("#dfedcc", "#7ca719", "#1f2c04"),
  },
  green: {
    base: createColorScale("#dde9e2", "#659878", "#15281d"),
    muted: createColorScale("#e2e7e4", "#7c9083", "#1e2521"),
    vivid: createColorScale("#d8ebe0", "#449f6c", "#072b19"),
  },
  cyan: {
    base: createColorScale("#dde9e7", "#6091a0", "#203b37"),
    muted: createColorScale("#e2e7e6", "#798c92", "#2d3836"),
    vivid: createColorScale("#d8ebe8", "#3b95ae", "#083e38"),
  },
  blue: {
    base: createColorScale("#dde2e9", "#68779f", "#242d3e"),
    muted: createColorScale("#e0e2e5", "#717889", "#292d34"),
    vivid: createColorScale("#dae2ee", "#5e75b5", "#1e2c48"),
  },
  purple: {
    base: createColorScale("#e3dde9", "#8d799f", "#271836"),
    muted: createColorScale("#e1dfe4", "#877f8f", "#231d2a"),
    vivid: createColorScale("#e5dbef", "#9372af", "#2b0f42"),
  },
  magenta: {
    base: createColorScale("#eadce4", "#b17396", "#3c1f2f"),
    muted: createColorScale("#e4dfe2", "#9b818f", "#32262c"),
    vivid: createColorScale("#f0d9e6", "#c5629d", "#451632"),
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
    // Gold has authored shades instead of interpolated anchors. Match each
    // existing stop's lightness and hue when adjusting its chroma.
    muted: {
      100: "#f6f5f5",
      200: "#eeeceb",
      300: "#d6d4d1",
      400: "#c5c0bb",
      500: "#beb7af",
      600: "#b2a89d",
      700: "#9a8f84",
      800: "#82766b",
      900: "#645b51",
    },
    vivid: {
      100: "#f8f5f3",
      200: "#f0ece8",
      300: "#dcd2c7",
      400: "#cfbea9",
      500: "#ceb394",
      600: "#c8a377",
      700: "#b28859",
      800: "#9a6f3d",
      900: "#785429",
    },
  },
} as const;
