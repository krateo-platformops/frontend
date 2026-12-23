import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * A key written twice in a catalog file. `JSON.parse` keeps the last one and says nothing, so two branches that each add
 * the same key with their own wording both look fine and the later line silently wins. The catalogs are flat, one
 * key per line at two spaces, so the lines are read as text.
 */
const duplicateKeys = (text: string): string[] => {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const line of text.split('\n')) {
    const key = /^ {2}"([^"]+)":/.exec(line)?.[1]
    if (key === undefined) { continue }
    if (seen.has(key)) { twice.add(key) }
    seen.add(key)
  }
  return [...twice]
}

const HERE = dirname(fileURLToPath(import.meta.url))

describe('a catalog file has each key once', () => {
  it('finds a key written twice (the control)', () => {
    expect(duplicateKeys('{\n  "a.b.c": "one",\n  "a.b.d": "two",\n  "a.b.c": "three"\n}')).toEqual(['a.b.c'])
    expect(duplicateKeys('{\n  "a.b.c": "one",\n  "a.b.d": "two"\n}')).toEqual([])
  })

  it.each(['en.json', 'it.json'])('%s has no key twice', (file) => {
    expect(duplicateKeys(readFileSync(join(HERE, file), 'utf8'))).toEqual([])
  })
})
