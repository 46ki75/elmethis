# elmethis

Elmethis is a multi-framework component library and design system. The
framework-neutral `@elmethis/core` package supplies shared schemas, design
tokens, generated DESIGN.md guides, A2UI catalogs, and language metadata to React, Solid, and Vue
implementations.

| Package                       | Purpose                                                        |
| ----------------------------- | -------------------------------------------------------------- |
| `@elmethis/core`              | Shared tokens, DESIGN.md guides, schemas, catalogs, registries  |
| `@elmethis/draw.io`           | Generates the [draw.io configuration][drawio] for GitHub Pages |
| `@elmethis/json-render`       | [Runtime helpers][json-render] and [JSON Schema][block-schema] |
| `@elmethis/react`             | React 19 components and hooks                                  |
| `@elmethis/solid`             | SolidJS components and reactive primitives                     |
| `@elmethis/solid-json-render` | [Solid 2 renderer][solid-json-render] for JSON Render specs     |
| `@elmethis/vue`               | Vue 3 components authored in TSX                               |

[drawio]: packages/drawio/README.md
[json-render]: packages/json-render/README.md
[block-schema]: packages/json-render/README.md#static-json-schema
[solid-json-render]: packages/solid-json-render/README.md

## Setup and tasks

Install [mise](https://mise.jdx.dev/installing-mise.html) 2026.9.9 or newer, then:

```sh
mise trust mise.toml
mise install node pnpm
mise run --silent setup
mise run --silent drawio:build
mise run --silent solid:browser:install
mise run --silent solid:check
```

`mise.toml` pins Node exactly; `package.json#packageManager` pins pnpm exactly.
Commit `mise.lock` and its `.mise/locks/` sidecars when updating tools. The lock
covers macOS arm64 and Linux x64/arm64. CI and devcontainers use these same pins.

Run `mise tasks ls --all` to discover root and package commands. Use
`mise run --silent check:quick` for fast feedback and `mise run --silent check` for the
complete workspace gate. `mise run --silent test` runs unit/SSR tests without browser
tests. Browser installation remains an explicit task. `mise run --silent pages:build`
assembles the Pages site. Component tasks build core and the AG-UI stub first when required.

`mise run --silent fmt` and `mise run --silent fmt-check` use Oxfmt over the same tracked
JS/TS/JSON scope; pass repeated `--file <repo-relative-path>` arguments for a
selection. Package checks apply their existing formatting policies and use
Oxlint with type-aware rules; CSS remains under Stylelint. React and Solid keep
their framework rules through Oxlint's JavaScript-plugin compatibility layer,
so those plugin packages retain ESLint peer dependencies even though this
repository no longer invokes ESLint. The root Oxlint config supplies global
options for editor and workspace linting; package scripts pass the same options
when run independently because nested configs cannot declare them. Tasks work
from the root or a subdirectory without shell activation. Make mise available
on PATH for editor and Git hooks too.

See `AGENTS.md` for repository commands and architecture, and `TESTING.md` for
the CSR, SSR, and browser test layers. The shared
[mise standard](https://github.com/46ki75/engineering-standard/blob/main/skills/engineering-standard/references/mise/README.md)
describes tool ownership and task conventions.

For the subscription-backed chat server, see the
[CopilotKit Codex setup](packages/copilotkit/README.md).

## Color exports

Run `mise run --silent core:build` to generate the palettes under `packages/core/dist/`.
Import the JavaScript object with `import { colors } from "@elmethis/core/colors"`,
read the JSON at `@elmethis/core/colors.json`, or load `colors.lua` from the
installed package or build output with `dofile(path)`.

All three formats contain the same hex colors (`#RRGGBB` or `#RRGGBBAA`), with
primitive scales under `primitive` and resolved roles under `semantic.light`
and `semantic.dark`. Hues such as `red` and `lime` have `base`, `muted`, and
`vivid` scales. `slate` and `gold` keep their base shades directly under the
hue; `gold` also has nested `muted` and `vivid` scales.
For example, use `colors.primitive.red.base[500]` in JavaScript or
`colors.primitive.red.base["500"]` in Lua. Shade keys are strings in Lua
and JSON. CSS joins the path with hyphens: `--elmethis-primitive-color-red-base-500`.
For web styling that follows the active color scheme, use semantic properties
from `@elmethis/core/tokens.css`.

## Dependency security

Review `pnpm audit --fix` overrides before installing: they can force incompatible
major upgrades. Upgrade the backend's Zod v4 dependency directly rather than using
a Zod override, which also rewrites v3/v4 union peer ranges. JSON Render uses
Zod 4 separately. The A2UI catalogs and `zod-to-json-schema` integration in
`@elmethis/core` still require v3 schemas. The v3 dependency remains
affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5),
which lists no patched v3 release. Resolving it requires a coordinated migration,
not a global v4 override. Do not suppress this audit finding.

The OpenTelemetry API override pins 1.9.0 because the transitive SDKs require
`<1.10.0`. The backend supplies Express v5 types for Slack Bolt's peer dependency
without globally overriding other consumers' Express types.

## Development Ports

- `packages/copilotkit/`: `19101` (also serves the stub Weather MCP server at `/mcp`)
- `packages/react/`: `19221`
- `packages/solid/`: `19241`
- `packages/solid-json-render/`: `19251`
- `packages/vue/`: `19231`
