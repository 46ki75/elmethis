# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# elmethis

A multi-framework component library / design system ("Elmethis Theme"), published to npm as
`@elmethis/*`. One framework-agnostic core feeds React, Solid, and Vue implementations. All three
framework libraries are shipped as Storybooks to GitHub Pages.

## Packages

| Package                | Path                   | Published     | Purpose                                                                                                                                            |
| ---------------------- | ---------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@elmethis/core`       | `packages/core`        | yes           | Framework-agnostic hub: shared Zod schemas/types, design tokens, A2UI catalogs, language icons. Every framework lib depends on it (`workspace:^`). |
| `@elmethis/draw.io`    | `packages/drawio`      | no (private)  | Generates the diagrams.net editor configuration hosted on GitHub Pages.                                                                             |
| `@elmethis/react`      | `packages/react`       | yes           | React 19 implementation with components and hooks. Storybook :19221                                                                                |
| `@elmethis/solid`      | `packages/solid`       | yes           | SolidJS implementation with component parity and Solid-native primitives. Storybook :19241                                                         |
| `@elmethis/vue`        | `packages/vue`         | yes           | Vue 3 implementation (authored in TSX); same component surface as React. Storybook :19231                                                          |
| `ikuma-theme`          | `packages/ikuma-theme` | VS Code / npm | VS Code dark/light extension; generates the published `@46ki75/ikuma-theme` Shiki package and Windows Terminal scheme                              |
| `@elmethis/ag-ui-stub` | `packages/ag-ui-stub`  | no (private)  | Deterministic, LLM-free in-process `AbstractAgent` for frontend tests                                                                              |
| `backend` (copilotkit) | `packages/copilotkit`  | no            | CopilotKit backend on Codex app-server with app-managed SIWC ChatGPT plan usage via the public Responses API (Hono :19101; also serves a stub Weather MCP at `/mcp`)                                                 |

`packages/mcp-server` and the root Cargo workspace (`crates/*`) are empty placeholders for a planned
Rust MCP server — no code yet.

## Commands

Use root **mise** tasks; read the setup instructions in `README.md` first.
Exact Node and pnpm pins come from `mise.toml` and `package.json`, respectively.
Run `mise tasks ls --all` for the full catalog. For example, `mise run --silent solid:dev`,
`mise run --silent solid:check:quick`, `mise run --silent solid:check`, and
`mise run --silent test` automatically build core and the AG-UI stub where required. Use
`mise run --silent check:quick` for fast feedback; `mise run --silent check` is the complete
workspace gate. Direct pnpm package commands are also available through
`mise exec -- pnpm ...`.

| Command                                          | Description                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| `pnpm install`                                   | Install all workspace deps                                              |
| `pnpm --filter @elmethis/core run build`         | Build core (tsdown + tokens.css + DESIGN.md + catalog JSON) first       |
| `pnpm --filter @elmethis/draw.io run build`      | Generate the diagrams.net configuration from core tokens                |
| `pnpm --filter @elmethis/ag-ui-stub run build`   | Build the in-process AG-UI test agent used by Solid tests and Storybook |
| `pnpm --filter ikuma-theme run build`            | Build VS Code, Shiki, Windows Terminal, and VSIX artifacts              |
| `pnpm --filter ikuma-theme run check`            | Format-check, type-check, and build all theme artifacts                 |
| `pnpm --filter @elmethis/<pkg> run dev`          | Storybook dev server (react :19221, solid :19241, vue :19231)           |
| `pnpm --filter @elmethis/<pkg> run check`        | fmt.check + lint + (css lint) + build.types                             |
| `pnpm --filter @elmethis/<pkg> run test.unit`    | Unit + SSR layer                                                        |
| `pnpm --filter @elmethis/<pkg> run test.browser` | Browser layer (real Chromium via Playwright)                            |

Run a single test (from inside the package, or via `--filter @elmethis/<pkg> exec`):

- unit: `pnpm exec vitest run src/path/foo.spec.tsx` (add `-t "name"` to filter by title)
- browser: `pnpm exec vitest run --config vitest.browser.config.ts src/path/foo.browser.spec.tsx`
- When fixing a bug, first write a test that reproduces it and confirm the test fails before changing
  the implementation.

Git hooks run via **lefthook** in the mise environment (`lefthook.yml`).
`mise run --silent fmt` and `mise run --silent fmt-check` select the same tracked files,
or accept repeated `--file` arguments. Pre-commit invokes `mise run check:quick`.

## Architecture

- **core is the single source of truth.** Design tokens (`src/style/token.ts` → emitted
  `tokens.css` and light/dark `DESIGN.md` files), A2UI Notion block catalogs, JSON schemas, and
  language-icon registries live here and are consumed by all three framework libs — defined once,
  mirrored everywhere.
- **draw.io is a generated artifact package.** `@elmethis/draw.io` consumes the public
  `@elmethis/core/tokens` entry point and emits `dist/draw.io-config.json`; build core first.
- **Component leadership is per-feature, not fixed to one framework.** The mature implementations
  keep the same component surface (same names, same props) per framework idiom, but which framework
  originates a given component varies. Check `git log` for a component before assuming which
  framework is its source of truth.
- **GitHub Pages deploys on push to `main`.** `pages-deploy.yml` runs `mise run pages:build`,
  which assembles the Storybooks under `/react`, `/solid`, and `/vue`, the A2UI catalog JSON,
  and the latest configuration at `/drawio/draw.io-config.json`.
- **Ikuma Theme has two distribution targets.** Its unscoped package manifest is the VS Code
  extension (`46ki75.ikuma-theme`); `scripts/build-npm.ts` emits the separately published scoped
  Shiki package (`@46ki75/ikuma-theme`) under `dist/npm`. The framework libraries currently consume
  the published Shiki package.
- **Per-package CI.** Component library workflows (`.github/workflows/<pkg>.yml`) run package
  gates covering lint, format checks, builds, Storybooks, and tests after building core.
  `ikuma-theme.yml` includes generation and VSIX packaging; `copilotkit.yml` runs the backend's
  lint, type, build, and unit-test gate.

## Gotchas

- Build `@elmethis/core` before working on draw.io/react/solid/vue, or their imports and `tokens.css`
  resolve to stale/missing output. The same build refreshes the generated design artifacts.
- Build `@elmethis/ag-ui-stub` before Solid AG-UI tests or Storybook; its workspace package exports built
  output from `dist`.
- Theme outputs are generated under `packages/ikuma-theme/dist` and ignored by Git. Build the theme
  before publishing its VS Code extension or `@46ki75/ikuma-theme` package.
- Tests split into two layers by file suffix (`*.spec.tsx` unit vs `*.browser.spec.tsx` Chromium)
  with **separate Vitest configs** — see `TESTING.md`.
