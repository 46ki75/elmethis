import { existsSync } from "node:fs";
import { cp, mkdir, writeFile } from "node:fs/promises";
import {
  ELMETHIS_BLOCK_CATALOG_ID as catalog,
  ELMETHIS_BLOCK_CATALOG_VERSION as version,
  elmethisBlockCatalog,
} from "@elmethis/json-render";

const dist = new URL("../dist/", import.meta.url);
const archive = new URL("../schemas/", import.meta.url);
const pinned = new URL(`schemas/v${version}/`, dist);
const base = `https://46ki75.github.io/elmethis/json-render/v${version}/`;

// Only superseded formats are frozen in Git. Never overwrite a released
// schema with the current generator, even if its version is reused by mistake.
if (existsSync(new URL(`v${version}/`, archive))) {
  throw new Error(`Block catalog v${version} is already archived`);
}
if (existsSync(archive)) {
  await cp(archive, new URL("schemas/", dist), { recursive: true });
}
await mkdir(pinned, { recursive: true });

async function emit(file, body) {
  const schema = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: base + file,
    ...body,
  };
  const json = `${JSON.stringify(schema, null, 2)}\n`;
  await writeFile(new URL(file, dist), json);
  await writeFile(new URL(file, pinned), json);
}

const spec = elmethisBlockCatalog.jsonSchema();
await emit("elmethis-block.schema.json", spec);
// Embed the spec so offline validators never need to fetch a remote $ref.
await emit("elmethis-block-document.schema.json", {
  type: "object",
  properties: {
    catalog: { const: catalog },
    version: { const: version },
    spec,
  },
  required: ["catalog", "version", "spec"],
  additionalProperties: false,
});
