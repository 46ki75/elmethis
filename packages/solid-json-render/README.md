# @elmethis/solid-json-render

Render [JSON Render](https://github.com/vercel-labs/json-render) specs with
Solid 2. The base renderer uses the shared `@elmethis/json-render` schema and
runtime helpers. Bring your own components or install the optional Elmethis
block registry. Neither requires the Solid 1 adapter.

Use `solid-js` and `@solidjs/web` 2.0.3 or later within v2, Zod 4, and
`@json-render/core` 0.24. With Vite, use `@solidjs/vite-plugin` and set
TypeScript's `jsxImportSource` to `@solidjs/web`.

```tsx
import { defineCatalog, schema, type Spec } from "@elmethis/json-render";
import { defineRegistry, Renderer } from "@elmethis/solid-json-render";
import { z } from "zod";

const catalog = defineCatalog(schema, {
  components: {
    Field: { props: z.object({ value: z.string() }) },
  },
  actions: {},
});

const views = defineRegistry(catalog, {
  components: {
    Field: (ctx) => (
      <input
        aria-label="Name"
        value={ctx.props.value}
        onInput={(e) => ctx.setBound("value", e.currentTarget.value)}
      />
    ),
  },
});

const spec: Spec = {
  root: "name",
  state: { name: "Ada" },
  elements: {
    name: { type: "Field", props: { value: { $bindState: "/name" } } },
  },
};

export const App = () => <Renderer {...views} spec={spec} />;
```

Read `ctx.props` inside JSX to keep expressions reactive. Render default
children with `ctx.children`, named slots with `ctx.slot("footer")`, and
forward events with `ctx.emit("press", event)`. `defineRegistry` validates
resolved props and action parameters against the catalog. A component with
invalid props stays hidden until they become valid. The Solid package still
re-exports the shared schema from its root and `/schema` entry points. For
catalog-only code, use `@elmethis/json-render` without installing Solid.

- **State:** Each mount owns a store seeded from `spec.state`. The `state` prop
  overrides that seed; a new seed object resets local state. Pass a core
  `StateStore` as `store` to own state externally instead. Use a separate store
  per SSR request. If provided, `getServerSnapshot()` supplies the initial state
  for both SSR and hydration before the client switches to `getSnapshot()`.
- **Actions:** `setState`, `pushState`, and `removeState` are built in. Register
  custom actions alongside components. Actions requesting confirmation are
  skipped unless the `confirm` callback approves them. A `watch` binding fires
  on changes, not on initial render or when replacing the store.
- **JSON streaming:** Pass results from `createSpecStreamCompiler<Spec>()` to a
  Solid signal and render `<Renderer {...views} spec={spec()} loading />`.
  Missing references can arrive later. Set `repeat.key` to a unique, stable
  field so edits follow rows through reordering. `loading` is forwarded to components;
  the host owns the stream. Validate generated specs and restrict the actions
  and state you expose before accepting untrusted input.
- **HTML streaming and hydration:** Use `solid({ ssr: true })` to compile the
  package's `solid` export for both targets. Render with `renderToString` or
  `renderToStream` from `@solidjs/web`, include the hydration script, and call
  `hydrate` with the same initial spec, registry, and state on the client.

## Elmethis blocks

Install `@elmethis/solid` to use the `/blocks` entry point. The base renderer
and `/schema` do not import the UI library.

```tsx
import type { Spec } from "@elmethis/json-render";
import { Renderer } from "@elmethis/solid-json-render";
import { elmethisBlockRegistry } from "@elmethis/solid-json-render/blocks";
import "@elmethis/solid/style.css";

export const Document = (props: { spec: Spec }) => (
  <Renderer registry={elmethisBlockRegistry} spec={props.spec} />
);
```

Pass a flat spec for [`elmethisBlockCatalog`](../json-render/README.md#document-blocks).
For [persisted documents](../json-render/README.md#persisted-block-documents),
call `parseBlockDocument` from `@elmethis/json-render` once when loading and
pass `document.spec` to the same renderer and registry.

`ToDo.checked`, `Toggle.open`, and `ContentTabs.value` accept `$bindState` or
`$bindItem` and emit `change`. Omit these props for local control. `Mermaid`
displays diagram source, and `Html` renders a sandboxed frame without scripts.
Links and media accept HTTP(S) or relative URLs; apply your own host restrictions
before displaying untrusted content.

For SSR, use the `solid` exports, not the precompiled browser bundles. Include
`@46ki75/ikuma-theme` in Vite's `ssr.noExternal` so Vite bundles the JSON themes
for server-side code highlighting. See the [hydration fixture](tests/hydration.mjs).

## Development

From the workspace root, `mise run --silent solid-json-render:dev` starts
Storybook on port 19251. Under **JSON Render → Block Types**, each
[block story](src/block-stories) has an editable `spec`. In Docs, choose
**Show code** to copy its JSON. See [Elmethis Blocks](src/blocks.stories.tsx)
for complete documents and streaming, or [custom components](src/example.tsx)
for a separate catalog.

Run `mise run --silent solid-json-render:check` for the package gate, including
Chromium and hydration. To run just the Vitest suites with coverage, use
`mise run --silent solid-json-render:coverage`. Both tasks write `index.html`
and `lcov.info` in `coverage/` (client), `coverage/ssr/`, and `coverage/browser/`
(Chromium). The standalone hydration and package export checks are not instrumented.
