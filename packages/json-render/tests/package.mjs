import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { z } from "zod";
import * as esm from "@elmethis/json-render";
import blockSchema from "@elmethis/json-render/elmethis-block.schema.json" with { type: "json" };
import { schema } from "@elmethis/json-render/schema";

const require = createRequire(import.meta.url);
const cjs = require("@elmethis/json-render");
assert.equal(esm.schema, schema);
assert.equal(cjs.schema, require("@elmethis/json-render/schema").schema);
assert.deepEqual(
  require("@elmethis/json-render/elmethis-block.schema.json"),
  blockSchema,
);
assert.deepEqual(
  blockSchema.properties.elements.additionalProperties.properties.type.enum,
  esm.elmethisBlockCatalog.componentNames,
);

for (const entry of [esm, cjs]) {
  assert.equal(entry.elmethisBlockCatalog.schema, entry.schema);
  // Core leaves optional `required` fields undefined; JSON omits them.
  assert.equal(
    JSON.stringify(blockSchema),
    JSON.stringify(entry.elmethisBlockCatalog.jsonSchema()),
  );
  assert.ok(entry.elmethisBlockCatalog.componentNames.includes("Paragraph"));
  const catalog = entry.defineCatalog(entry.schema, {
    components: { Title: { props: z.object({ text: z.string() }) } },
    actions: {},
  });
  const result = catalog.validate({
    root: "title",
    elements: { title: { type: "Title", props: { text: "Hello" } } },
  });
  assert.equal(result.success, true);
}
console.log("ESM and CommonJS catalogs match the exported block JSON Schema.");
