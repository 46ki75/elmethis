import assert from "node:assert/strict";
import { createRequire } from "node:module";
import Ajv2020 from "ajv/dist/2020.js";
import { z } from "zod";
import * as esm from "@elmethis/json-render";
import blockSchema from "@elmethis/json-render/elmethis-block.schema.json" with { type: "json" };
import componentSchema from "@elmethis/json-render/elmethis-block-component.schema.json" with { type: "json" };
import documentSchema from "@elmethis/json-render/elmethis-block-document.schema.json" with { type: "json" };
import { schema } from "@elmethis/json-render/schema";

const require = createRequire(import.meta.url);
const cjs = require("@elmethis/json-render");
assert.equal(esm.schema, schema);
assert.equal(cjs.schema, require("@elmethis/json-render/schema").schema);
const version = esm.ELMETHIS_BLOCK_CATALOG_VERSION;
const ajv = new Ajv2020({ strict: true });
for (const [file, definition] of [
  ["elmethis-block.schema.json", blockSchema],
  ["elmethis-block-document.schema.json", documentSchema],
  ["elmethis-block-component.schema.json", componentSchema],
]) {
  assert.equal(
    definition.$schema,
    "https://json-schema.org/draft/2020-12/schema",
  );
  assert.equal(
    definition.$id,
    `https://46ki75.github.io/elmethis/json-render/v${version}/${file}`,
  );
  assert.deepEqual(require(`@elmethis/json-render/${file}`), definition);
  assert.deepEqual(
    require(`@elmethis/json-render/v${version}/${file}`),
    definition,
  );
}
const validateFlat = ajv.compile(blockSchema);
const validateDocument = ajv.compile(documentSchema);
const validateComponent = ajv.compile(componentSchema);
assert.deepEqual(
  componentSchema.oneOf.map((variant) => variant.properties.type.const),
  esm.elmethisBlockCatalog.componentNames,
);
for (const { properties } of componentSchema.oneOf) {
  const name = properties.type.const;
  assert.equal(properties.props.$ref, `#/$defs/${name}Props`);
  const { $schema, ...props } = z.toJSONSchema(
    esm.elmethisBlockCatalog.data.components[name].props,
    { io: "input" },
  );
  assert.equal($schema, componentSchema.$schema);
  assert.deepEqual(componentSchema.$defs[`${name}Props`], props);
}
for (const component of [
  { type: "Heading", props: { level: 2 } },
  { type: "Divider", props: {} },
  { type: "RichText", props: { text: "Title", color: "#AABBCC" } },
  { type: "NotionCallout", props: { icon: { kind: "emoji", emoji: "🌱" } } },
]) {
  assert.equal(validateComponent(component), true);
}
for (const component of [
  { type: "Unknown", props: {} },
  { type: "Divider" },
  { type: "Divider", props: { text: "extra" } },
  { type: "Heading", props: { level: 7 } },
  { type: "Heading", props: { text: "missing level" } },
  { type: "NotionCallout", props: { icon: { kind: "image", emoji: "🌱" } } },
]) {
  assert.equal(validateComponent(component), false);
}
const spec = {
  root: "title",
  elements: { title: { type: "Heading", props: { level: 1, text: "Hello" } } },
};
const document = esm.createBlockDocument(spec);
assert.equal(validateFlat(spec), true);
assert.equal(validateFlat(document), false);
assert.equal(validateDocument(document), true);
assert.equal(validateDocument(spec), false);
assert.equal(validateDocument({ ...document, version: "99.0" }), false);
assert.equal(validateDocument({ ...document, catalog: "other" }), false);
assert.equal(
  validateDocument({
    ...document,
    spec: { root: "x", elements: { x: { type: "Unknown", props: {} } } },
  }),
  false,
);
const { $id, $schema, ...flat } = blockSchema;
assert.deepEqual(documentSchema.properties.spec, flat);
assert.deepEqual(
  blockSchema.properties.elements.additionalProperties.properties.type.enum,
  esm.elmethisBlockCatalog.componentNames,
);

for (const entry of [esm, cjs]) {
  assert.equal(entry.elmethisBlockCatalog.schema, entry.schema);
  // Core leaves optional `required` fields undefined; JSON omits them.
  assert.equal(
    JSON.stringify(flat),
    JSON.stringify(entry.elmethisBlockCatalog.jsonSchema()),
  );
  assert.deepEqual(entry.parseBlockDocument(spec), document);
  assert.deepEqual(entry.parseBlockDocument(document), document);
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
