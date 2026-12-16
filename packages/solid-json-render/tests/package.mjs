import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { renderToString } from "@solidjs/web";
import { schema as sharedSchema } from "@elmethis/json-render";
import * as esm from "@elmethis/solid-json-render";
import { schema } from "@elmethis/solid-json-render/schema";

const require = createRequire(import.meta.url);
const cjs = require("@elmethis/solid-json-render");
const manifest = require("../package.json");

for (const entry of Object.values(manifest.exports)) {
  for (const file of Object.values(entry)) {
    await access(new URL(`../${file}`, import.meta.url));
  }
}

assert.equal(esm.schema, sharedSchema);
assert.equal(esm.schema, schema);
assert.equal(cjs.schema, require("@elmethis/json-render").schema);
assert.equal(cjs.schema, require("@elmethis/solid-json-render/schema").schema);

for (const entry of [esm, cjs]) {
  const html = renderToString(() =>
    entry.Renderer({
      registry: { Title: (ctx) => ctx.props.text },
      spec: {
        root: "title",
        state: { text: "Hello" },
        elements: {
          title: { type: "Title", props: { text: { $state: "/text" } } },
        },
      },
    }),
  );
  assert.equal(html, "Hello");
}
console.log("ESM and CommonJS renderer and schema exports passed.");
