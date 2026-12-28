/* eslint-disable no-console */
/** Writes src/icons/staticIcons.generated.ts (see staticIcons.ts). `--check` fails when the committed file is stale. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { renderModule, scanNames } from './staticIcons'

const uiDir = process.cwd()
const OUTPUT = join(uiDir, 'src', 'icons', 'staticIcons.generated.ts')
const roots = [join(uiDir, 'src'), join(uiDir, '..', 'helm'), join(uiDir, '..', 'examples'), join(uiDir, '..', 'docs')]
// Icon names that the charts of OTHER repositories use, one per line (`#` starts a comment). Committed, so that the check below reproduces.
const CHARTS = join(uiDir, 'scripts', 'static-icons.charts.txt')
const chartNames = readFileSync(CHARTS, 'utf8').split('\n').map((line) => line.replace(/#.*/, '').trim())
  .filter(Boolean)
const text = renderModule([...new Set([...scanNames(roots), ...chartNames])].sort(), chartNames.length)

if (process.argv.includes('--check')) {
  if (readFileSync(OUTPUT, 'utf8') !== text) {
    console.error('src/icons/staticIcons.generated.ts is stale: run `npm run gen-static-icons` and commit it.')
    process.exit(1)
  }
  console.log('static icons are current')
} else {
  writeFileSync(OUTPUT, text)
  console.log(`wrote ${OUTPUT}`)
}
