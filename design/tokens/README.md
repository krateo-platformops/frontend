# Krateo design tokens

`krateo-tokens.json` is generated from `ui/src/theme/tokens.ts` by `ui/scripts/gen-design-tokens.ts`
and committed. Do not edit it; run `cd ui && npx tsx scripts/gen-design-tokens.ts`. CI regenerates it
and fails on any difference.

The file at a release tag is the published artifact (the repo is public):

    https://raw.githubusercontent.com/krateo-platformops/frontend/<tag>/design/tokens/krateo-tokens.json

Pin a tag and verify a checksum when fetching.

## Shape

| Key | Content |
| --- | --- |
| `schemaVersion` | `1` |
| `source` | `ui/src/theme/tokens.ts` |
| `color`, `colorDark` | the palette, light and dark, same keys in both |
| `semantic` | `{ light, dark }`: the `--krateo-color-*` semantic colours by name (e.g. `color-text-link-hover`) |
| `layout` | `headerHeight`, `headerIconSize` (px numbers) |
| `radius`, `spacing` | px numbers |
| `elevation`, `elevationDark` | box-shadow strings |
| `typography` | `family`, `display`, `mono` font stacks and `weight` (lighter .. bolder) |
| `text` | the `--krateo-text-*` sizes by role (`display`, `h1` .. `caption`), as px strings |
| `navBand` | `{ light, dark }`, each `{ start, end }`: the navigation band gradient |
| `antd` | `{ light, dark }`: the full antd 6 `ThemeConfig` (`token` and `components`) from `getAntdTheme(mode)` |

Keys are sorted, so a diff shows only real changes.

### antd `algorithm`

A `ThemeConfig` carries antd's algorithm functions. They are written by name, as an array in order:
`defaultAlgorithm`, `darkAlgorithm`, `compactAlgorithm` (antd's `theme.<name>`). Any other function in the
config fails generation rather than being dropped.

## schemaVersion policy

Bump `schemaVersion` only for a breaking change: a key renamed or removed, or a value changing type.
Adding a key or a token is not breaking and does not bump it. A consumer should fail when a key it uses
is missing, not when a new one appears.

## Logos, at the same tag

- `ui/src/assets/images/logo_big.svg`
- `ui/src/assets/images/logo_glyph.svg`
- `ui/public/favicon.svg`
