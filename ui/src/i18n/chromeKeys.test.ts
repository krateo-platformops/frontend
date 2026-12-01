import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * THE CATALOG AND THE CODE AGREE (issue #317, step 2).
 *
 * The key type already refuses a `t('app.x')` that is not in en.json at compile time. This closes the
 * rest: a key used where the type cannot see it (a key held in a table, built before a call), and the
 * other direction: a catalog entry nothing uses, which a translator would translate for nothing.
 */
const SRC = join(__dirname, '..')

const sourcesOf = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) { return sourcesOf(path) }
  const isSource = /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')
  return isSource ? [path] : []
})

const KEY = /(['"`])(app\.[a-z0-9]+(?:[.-][a-z0-9]+)*)\1/g

const used = new Map<string, string[]>()
for (const file of sourcesOf(SRC)) {
  // Comments name keys as examples; only code uses one.
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  for (const match of code.matchAll(KEY)) {
    used.set(match[2], [...(used.get(match[2]) ?? []), file.slice(SRC.length + 1)])
  }
}

// A diagnostic's message is named by its code, which is passed to `diag('<code>', …)` without the
// catalog prefix (pages/ControllerBuilder/diagnostic.ts); that call is its use.
const DIAG = /\bdiag\(\s*'([a-z0-9]+(?:[.-][a-z0-9]+)*)'/g
for (const file of sourcesOf(SRC)) {
  for (const match of readFileSync(file, 'utf8').matchAll(DIAG)) {
    const key = `app.controller.diag.${match[1]}`
    used.set(key, [...(used.get(key) ?? []), file.slice(SRC.length + 1)])
  }
}

const catalog = new Set(Object.keys(en))

describe('the app message catalog', () => {
  it('finds keys to check: neither walk silently matched nothing', () => {
    expect(used.size).toBeGreaterThan(100)
    expect(catalog.size).toBeGreaterThan(100)
  })

  it('has every key the code uses', () => {
    expect([...used.keys()].filter((key) => !catalog.has(key)).map((key) => `${key} (${used.get(key)?.[0]})`)).toEqual([])
  })

  it('has no key the code does not use', () => {
    expect([...catalog].filter((key) => !used.has(key))).toEqual([])
  })

  it('names every key app.<area>.<component>.<purpose>, lowercase, dot-separated, kebab inside a segment', () => {
    expect([...catalog].filter((key) => !/^app\.[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*){2,}$/.test(key))).toEqual([])
  })

  it('has no key in the Italian catalog that English lacks (the translations are a later step, and may be empty)', () => {
    expect(Object.keys(it_).filter((key) => !catalog.has(key))).toEqual([])
  })
})
