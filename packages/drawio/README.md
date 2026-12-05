# Elmethis draw.io configuration

A [draw.io](https://app.diagrams.net/) editor configuration generated from
`@elmethis/core` design tokens.

## Use in draw.io

1. Open the [hosted configuration JSON](https://46ki75.github.io/elmethis/drawio/draw.io-config.json) and copy its contents.
2. In draw.io, open **Extras > Configuration** and paste the contents into the **JSON** tab.
3. Click **Apply** and reload the editor.

The URL serves the latest GitHub Pages deployment. To update a pasted configuration,
copy and apply the JSON again.

The generated configuration uses explicit `light-dark()` color pairs with
simple adaptive colors, Elmethis color palettes and named color schemes, and
the Elmethis sans-serif and monospace fonts for shapes, connectors, standalone
text, and SVG font embedding.

The configuration intentionally leaves `override`, editor layout, libraries,
and keyboard behavior to the user or deployment.

## Build locally

After [workspace setup](../../README.md#setup-and-tasks), run:

```sh
mise run --silent drawio:build
```

This builds core as needed and writes `packages/drawio/dist/draw.io-config.json`.
The generator is private; new configurations are distributed through GitHub Pages, not npm.
