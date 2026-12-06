import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { themeFamily } from "./theme.ts";

const { values } = parseArgs({ options: { check: { type: "boolean" } } });
const output = new URL("../themes/elmethis.json", import.meta.url);
const json = `${JSON.stringify(themeFamily, null, 2)}\n`;

if (values.check) {
  const current = await readFile(output, "utf8").catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return undefined;
      }
      throw error;
    },
  );
  if (current !== json) {
    console.error(
      "Regenerate themes/elmethis.json: mise run --silent theme:build",
    );
    process.exitCode = 1;
  }
} else {
  await mkdir(new URL(".", output), { recursive: true });
  await writeFile(output, json);
}
