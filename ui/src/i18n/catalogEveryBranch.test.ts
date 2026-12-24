import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * EVERY BRANCH THAT CHOOSES BETWEEN KEYS HAS EACH OF ITS KEYS IN BOTH LANGUAGES.
 *
 * What chromeKeys.test.ts already holds: every key the code spells exists in en.json, and every chart key has an Italian entry.
 * What it leaves open: a key the CODE spells may lack its Italian entry, because it.json is partial on purpose (a key it lacks falls back to
 * English). That is right for a text not yet translated, and wrong for a branch: `n === 0 ? t('a') : t('b')`, a map `{ ok: 'app.x.ok', bad: 'app.x.bad' }`
 * or a `switch` shows the English of the branch that was not translated, in an Italian page, for the one state that reaches it. Each branch is seen
 * on its own only when that state happens, so no screen test sees them all. The guard reads every key a ternary, a map or a switch names, and
 * holds each to both catalogs. A key the code spells outside a branch is held to the same, since a text the code shows should be read in the
 * language of the person.
 *
 * The scan and the verdict are two functions, so the control can hand them a snippet of its own and see the verdict go red on a missing Italian.
 */
const SRC = join(__dirname, '..')

const sourcesOf = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) { return sourcesOf(path) }
  return /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : []
})

const KEY = /(['"`])(app\.[a-z0-9]+(?:[.-][a-z0-9]+)*)\1/g

/** The keys a source text spells as whole string literals, comments left out. */
const keysIn = (source: string): string[] => {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return [...code.matchAll(KEY)].map((match) => match[2])
}

/** The keys of `keys` that the catalog `catalog` lacks. */
const lacking = (keys: string[], catalog: Record<string, string>): string[] => [...new Set(keys)].filter((key) => !(key in catalog)).sort()

describe('every key the code spells, in a branch or not, is in both languages', () => {
  const spelled = sourcesOf(SRC).flatMap((file) => keysIn(readFileSync(file, 'utf8')))

  it('finds the keys to check: the walk did not silently match nothing', () => {
    expect(new Set(spelled).size).toBeGreaterThan(100)
  })

  it('finds each key of a ternary, a map and a switch (the control for the scan)', () => {
    const snippet = [
      "const a = n === 0 ? t('app.t.zero') : t('app.t.some')",
      "const b = { ok: 'app.m.ok', bad: \"app.m.bad\" }",
      "switch (x) { case 1: return t('app.s.one'); default: return t(`app.s.other`) }",
      "// t('app.c.in-a-comment')",
    ].join('\n')
    expect(keysIn(snippet).sort()).toEqual(['app.m.bad', 'app.m.ok', 'app.s.one', 'app.s.other', 'app.t.some', 'app.t.zero'])
  })

  it('goes red on a branch whose key has no Italian (the control for the verdict)', () => {
    const branch = keysIn("const x = ok ? t('app.widgets.form.reset') : t('app.widgets.form.reset-nothing-yet')")
    expect(lacking(branch, it_)).toEqual(['app.widgets.form.reset-nothing-yet'])
    expect(lacking(keysIn("t('app.widgets.form.reset')"), { 'app.widgets.form.reset': 'Reimposta' })).toEqual([])
  })

  it.each([['en', en], ['it', it_]] as const)('has every spelled key in %s', (_name, catalog) => {
    expect(lacking(spelled, catalog)).toEqual([])
  })
})
