# @elmethis/json-render

Define [JSON Render](https://json-render.dev/) catalogs for servers and UI
adapters without installing a UI framework. This package uses `@json-render/core`
0.24 and Zod 4. It does not render components.

```ts
import { defineCatalog, schema, type Spec } from "@elmethis/json-render";
import { z } from "zod";

export const catalog = defineCatalog(schema, {
  components: {
    Paragraph: { props: z.object({ text: z.string() }) },
    Divider: { props: z.object({}) },
  },
  actions: {},
});

const spec: Spec = {
  root: "intro",
  elements: {
    intro: { type: "Paragraph", props: { text: "Welcome" }, children: [] },
  },
};

const result = catalog.validate(spec);
if (!result.success) throw result.error;
```

Use `catalog.prompt()` for generation instructions and `catalog.jsonSchema()`
for structured output. `defineCatalog` is re-exported from `@json-render/core`.
`@elmethis/json-render/schema` exports the JavaScript schema definition for
building custom catalogs, not a JSON file.

`@json-render/core@0.24.0` can reject raw expressions such as `$bindState` in
`catalog.validate()` when the catalog has exactly one component. The Solid
adapter checks resolved props separately at render time.

## Document blocks

`elmethisBlockCatalog` describes Notion-style documents using the same flat
JSON Render schema. It accepts JSON Render specs, not raw Notion API responses.
Use `elmethisBlockCatalog.prompt()` for generation and
`elmethisBlockCatalog.validate(spec)` to check the result.

```ts
import { elmethisBlockCatalog, type Spec } from "@elmethis/json-render";

const spec: Spec = {
  root: "page",
  elements: {
    page: { type: "Column", props: {}, children: ["title", "body"] },
    title: { type: "Heading", props: { level: 1, text: "Field notes" } },
    body: { type: "Paragraph", props: {}, children: ["intro"] },
    intro: {
      type: "RichText",
      props: { text: "Day one", decoration: ["bold"] },
    },
  },
};

const result = elmethisBlockCatalog.validate(spec);
```

Use `children` for ordered content and `slots` for named groups such as
`Toggle.summary`, `Table.header`, and `ContentTabs.labels`. See the
[block definitions](src/blocks.ts) for props and generation hints and the
[Solid examples](../solid-json-render/src/blocks.stories.tsx) for complete specs.

### Persisted block documents

The first block catalog version is `0.1`, independent of the npm package version.
Store the version **outside** the JSON Render spec:

```json
{
  "catalog": "elmethis-block",
  "version": "0.1",
  "spec": {
    "root": "title",
    "elements": { "title": { "type": "Heading", "props": { "level": 1, "text": "Field notes" } } }
  }
}
```

```ts
import { createBlockDocument, parseBlockDocument } from "@elmethis/json-render";

const saved = JSON.stringify(createBlockDocument(spec));
const document = parseBlockDocument(JSON.parse(saved));
// Pass document.spec to the renderer, not the envelope.
```

`createBlockDocument` writes the current format. `parseBlockDocument` accepts
both legacy flat specs and current envelopes and returns an `ElmethisBlockDocument`.
Both validate the block catalog and references. They throw on invalid input;
unknown catalogs and versions never fall back to the latest. For JSONL streams,
keep patch paths relative to the flat spec and wrap it only after completion.

### Static JSON Schema

Use the [flat spec schema](https://46ki75.github.io/elmethis/json-render/elmethis-block.schema.json)
for renderer input or the [document schema](https://46ki75.github.io/elmethis/json-render/elmethis-block-document.schema.json)
for stored envelopes. For typed bindings, use the
[component schema](https://46ki75.github.io/elmethis/json-render/elmethis-block-component.schema.json)
for a resolved `{ type, props }` pair. All three files use JSON Schema Draft
2020-12 and are self-contained.
The unversioned links point to the latest format. To pin a catalog version, add
`v0.1/` before the filename in either the URL or the npm import:

```js
import blockSchema from "@elmethis/json-render/elmethis-block.schema.json" with { type: "json" };
import componentSchema from "@elmethis/json-render/v0.1/elmethis-block-component.schema.json" with { type: "json" };
import documentSchema from "@elmethis/json-render/v0.1/elmethis-block-document.schema.json" with { type: "json" };
```

The flat and document schemas use `elmethisBlockCatalog.jsonSchema()`. They
check structure and component names but leave `props` open. The component
schema pairs each name with its Zod input schema in `$defs` (for example,
`HeadingProps`). It checks literal props, not expressions, children, or slots.
Use `parseBlockDocument` for reference checks and runtime refinements such
as URL protocols and the choice between `Html.html` and `Html.src`.

### Changing the block format

`mise run --silent json-render:build` generates the current schemas in `dist/`
and `dist/schemas/v<version>/`. Do not commit the current build output.
For a new format, copy the superseded `dist/schemas/v<version>/` from the
previous build into `packages/json-render/schemas/` unchanged before editing
the catalog. Bump `ELMETHIS_BLOCK_CATALOG_VERSION` (minor for additions, major
for incompatible changes), keep a reader for the old format, and test that it
normalizes to the current spec. Runtime-only changes need no catalog bump.

The build includes archived versions in npm and Pages. The Solid workflow
reports changes to the latest schemas and rejects changes to existing versioned
files. Review prop and behavior changes separately; the static schemas cannot
detect them all.

## Renderer adapters

- `defineActionHandlers` validates resolved parameters against the catalog.
  `dispatchActions` runs bindings in order against a core `StateStore`, including
  the built-in `setState`, `pushState`, and `removeState` actions.
- `resolveRepeatRows` computes keys and absolute item paths before filtering.
- `rebaseState` applies changes between successive stream snapshots to locally
  edited state. Pass the spec as the fourth argument to match repeated rows by
  `repeat.key`; unkeyed rows match by position. Keep a detached copy of the
  previous input: the core stream compiler can mutate nested objects in place.
  When starting an independent stream from edited state, seed a new store with
  `structuredClone(current)` and keep a separate copy as the previous input.
  This resets position tracking even if the new seed equals an older snapshot.
  Reusing a store across streams only recognizes recent, distinct seeds; it
  cannot reliably distinguish a restart from continued local edits.
  Custom store adapters that rebase streams should call
  `carryStreamPositions(previous, next, path)` on immutable local edits to
  preserve unkeyed positions after removals. If you shallow-copy a snapshot
  to continue the same stream, use `carryStreamPositions(snapshot, copy, "")`
  to transfer its history explicitly. This matters when distinct stores share
  the same arrays and a shallow copy alone cannot identify the source store.

Keep the catalog in a shared module and register components in the UI adapter.
For Solid 2, use `defineRegistry` and `Renderer` from `@elmethis/solid-json-render`.

Run `mise run --silent json-render:check` from the workspace root to check the
build, types, formatting, lint, unit tests, and public ESM and CommonJS exports.
To run just the unit tests with coverage, use `mise run --silent json-render:coverage`.
Both tasks write `coverage/index.html` and `coverage/lcov.info` in this package.
