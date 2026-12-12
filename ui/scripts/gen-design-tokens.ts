/* eslint-disable no-console */
/**
 * Writes design/tokens/krateo-tokens.json from ui/src/theme/tokens.ts: the machine-readable design
 * tokens other repos (the Keycloak theme) fetch at a frontend tag. Nothing is written by hand; every
 * value comes from the tokens.ts exports.
 *
 *   tsx scripts/gen-design-tokens.ts          write the file
 *   tsx scripts/gen-design-tokens.ts --check  fail (exit 1) when the committed file differs
 *
 * The antd ThemeConfig holds functions: `algorithm` is antd's own algorithm functions. A function is
 * serialized to its stable antd name (`defaultAlgorithm`, `darkAlgorithm`, `compactAlgorithm`); any
 * other function is an error, never silently dropped. Keys are sorted so a diff shows only real change.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { theme as antdAlgorithms } from 'antd'

import {
  color, colorDark, elevation, elevationDark, getAntdTheme, KRATEO_BASE, KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT, layout, navGradient, radius, spacing, typography,
} from '../src/theme/tokens'

export const SCHEMA_VERSION = 1
export const SOURCE = 'ui/src/theme/tokens.ts'
export const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../design/tokens/krateo-tokens.json')

const ALGORITHM_NAMES = new Map<unknown, string>([
  [antdAlgorithms.defaultAlgorithm, 'defaultAlgorithm'],
  [antdAlgorithms.darkAlgorithm, 'darkAlgorithm'],
  [antdAlgorithms.compactAlgorithm, 'compactAlgorithm'],
])

/** Plain, key-sorted JSON data; functions become their antd algorithm name or throw. */
const plain = (value: unknown, path: string): unknown => {
  if (typeof value === 'function') {
    const name = ALGORITHM_NAMES.get(value)
    if (name === undefined) { throw new Error(`${path}: a function that is not an antd algorithm cannot be serialized`) }
    return name
  }
  if (Array.isArray(value)) { return value.map((item, index) => plain(item, `${path}[${index}]`)) }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right, 'en'))
      .map(([key, item]) => [key, plain(item, `${path}.${key}`)]))
  }
  return value
}

export const buildTokens = (): unknown => plain({
  antd: { dark: getAntdTheme('dark'), light: getAntdTheme('light') },
  color,
  colorDark,
  elevation,
  elevationDark,
  layout,
  navBand: { dark: navGradient('dark'), light: navGradient('light') },
  radius,
  schemaVersion: SCHEMA_VERSION,
  semantic: { dark: KRATEO_SEMANTIC_DARK, light: KRATEO_SEMANTIC_LIGHT },
  source: SOURCE,
  spacing,
  text: Object.fromEntries(Object.entries(KRATEO_BASE).filter(([key]) => key.startsWith('text-')).map(([key, size]) => [key.slice('text-'.length), size])),
  typography,
}, '$')

export const render = (): string => `${JSON.stringify(buildTokens(), null, 2)}\n`

const main = (): void => {
  const next = render()
  if (process.argv.includes('--check')) {
    let current = ''
    try { current = readFileSync(OUTPUT, 'utf8') } catch { /* missing */ }
    if (current !== next) {
      console.error('design/tokens/krateo-tokens.json is out of date with ui/src/theme/tokens.ts. Run: npx tsx scripts/gen-design-tokens.ts')
      process.exit(1)
    }
    console.log('design tokens are in step with tokens.ts')
    return
  }
  writeFileSync(OUTPUT, next)
  console.log(`wrote ${OUTPUT}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { main() }
