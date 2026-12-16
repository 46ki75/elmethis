import { writeFile } from "node:fs/promises";
import { elmethisBlockCatalog } from "@elmethis/json-render";

const output = new URL("../dist/elmethis-block.schema.json", import.meta.url);
await writeFile(
  output,
  `${JSON.stringify(elmethisBlockCatalog.jsonSchema(), null, 2)}\n`,
);
