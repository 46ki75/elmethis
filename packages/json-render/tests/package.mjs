import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { z } from "zod";
import * as esm from "@elmethis/json-render";
import { schema } from "@elmethis/json-render/schema";

const require = createRequire(import.meta.url);
const cjs = require("@elmethis/json-render");
assert.equal(esm.schema, schema);
assert.equal(cjs.schema, require("@elmethis/json-render/schema").schema);

for (const entry of [esm, cjs]) {
  assert.equal(entry.elmethisBlockCatalog.schema, entry.schema);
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
console.log("ESM and CommonJS catalogs work without a UI renderer.");
