import { mkdir, writeFile } from "node:fs/promises";

import { colors } from "../src/style/colors";

interface PaletteTable {
  readonly [key: string]: string | PaletteTable;
}

const luaString = (value: string): string => {
  // Color names, shades, and hex values need no Lua string escapes.
  if (!/^[a-z0-9#-]+$/i.test(value)) {
    throw new Error(`Unsupported Lua palette string: ${value}`);
  }
  return `"${value}"`;
};

const luaTable = (table: PaletteTable, depth = 0): string => {
  const indent = "  ".repeat(depth);
  const entries = Object.entries(table).map(([key, value]) => {
    const literal =
      typeof value === "string" ? luaString(value) : luaTable(value, depth + 1);
    return `${indent}  [${luaString(key)}] = ${literal},\n`;
  });
  return `{\n${entries.join("")}${indent}}`;
};

const out = new URL("../dist/", import.meta.url);
await mkdir(out, { recursive: true });
await Promise.all([
  writeFile(
    new URL("colors.json", out),
    `${JSON.stringify(colors, null, 2)}\n`,
  ),
  writeFile(new URL("colors.lua", out), `return ${luaTable(colors)}\n`),
]);
console.log("Wrote dist/colors.json and dist/colors.lua");
