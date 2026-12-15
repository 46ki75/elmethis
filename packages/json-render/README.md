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
The schema is also available at `@elmethis/json-render/schema`.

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

## Renderer adapters

- `defineActionHandlers` validates resolved parameters against the catalog.
  `dispatchActions` runs bindings in order against a core `StateStore`, including
  the built-in `setState`, `pushState`, and `removeState` actions.
- `resolveRepeatRows` computes keys and absolute item paths before filtering.
- `rebaseState` applies changes between successive stream snapshots to locally
  edited state. Keep a detached copy of the previous input: the core stream
  compiler can mutate nested objects in place.

Keep the catalog in a shared module and register components in the UI adapter.
For Solid 2, use `defineRegistry` and `Renderer` from `@elmethis/solid-json-render`.

Run `mise run --silent json-render:check` from the workspace root to check the
build, types, formatting, lint, unit tests, and public ESM and CommonJS exports.
To run just the unit tests with coverage, use `mise run --silent json-render:coverage`.
Both tasks write `coverage/index.html` and `coverage/lcov.info` in this package.
