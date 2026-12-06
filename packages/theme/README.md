# Elmethis Theme for Zed

**Elmethis Dark** uses the Elmethis interface palette and approximates
[Everforest Dark](https://github.com/sainnhe/everforest/blob/master/palette.md#highlights)
syntax colors with Elmethis color tokens.
The theme structure builds on Zed’s
[One Dark](https://github.com/zed-industries/zed/blob/v1.31.0/assets/themes/one/one.json)
theme. The One Dark MIT license is in [LICENSE](LICENSE).

To try it, run `zed: install dev extension` from Zed’s command palette and
select `packages/theme`. Then run `theme selector: toggle` and select
**Elmethis Dark**.

## Development

Edit the palette and style mappings in [`scripts/theme.ts`](scripts/theme.ts),
then regenerate the theme from the repository root:

```sh
mise run --silent theme:build
mise run --silent theme:check
```

Commit the generated [`themes/elmethis.json`](themes/elmethis.json) so Zed can
load the extension without a build. Don’t edit the generated file directly.
