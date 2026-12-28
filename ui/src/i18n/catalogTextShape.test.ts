import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * Two mistakes a text table can carry into a catalog without any other test seeing them:
 *   - a stray table bar: a request table with an empty column made the importer read on one cell, so five texts began
 *     with "| ". A text never starts or ends with a bar (a bar inside one, as a separator, is fine).
 *   - the two languages swapped: a column read one off puts the Italian in en.json and a note in it.json. An English
 *     text that holds Italian function words and no English one, or an Italian text that holds English ones and no
 *     Italian one, is swapped.
 * The catalogs are flat objects of strings, so they are read as JSON.
 */
const ITALIAN = '\\b(non|della|delle|nella|nel|viene|sono|degli|dei|alla|dal|il|gli)\\b'
const ENGLISH = '\\b(the|and|with|your|this|is|are|to|of|for|not|you)\\b'
const count = (text: string, words: string): number => text.match(new RegExp(words, 'gi'))?.length ?? 0

const barAtAnEnd = (catalog: Record<string, string>): string[] => Object.entries(catalog)
  .filter(([, text]) => /^\s*\|/.test(text) || /\|\s*$/.test(text))
  .map(([key]) => key)

const swapped = (en: Record<string, string>, it: Record<string, string>): string[] => [
  ...Object.entries(en).filter(([, text]) => count(text, ITALIAN) >= 2 && count(text, ENGLISH) === 0).map(([key]) => `en ${key}`),
  ...Object.entries(it).filter(([, text]) => count(text, ENGLISH) >= 3 && count(text, ITALIAN) === 0).map(([key]) => `it ${key}`),
]

const HERE = dirname(fileURLToPath(import.meta.url))
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(join(HERE, file), 'utf8')) as Record<string, string>

describe('a catalog text has no stray table bar and is in its own language', () => {
  it('finds a text with a bar at an end, and one swapped (the controls)', () => {
    expect(barAtAnEnd({ 'a.b.c': '| Sign in again', 'a.b.d': 'Sign in', 'a.b.e': 'Sign in |', 'a.b.f': 'one | two' })).toEqual(['a.b.c', 'a.b.e'])
    expect(swapped({ 'a.b.c': 'Le impostazioni non sono mostrate nella pagina.' }, { 'a.b.c': 'Values card, under the source line of the page' })).toEqual(['en a.b.c', 'it a.b.c'])
    expect(swapped({ 'a.b.c': 'Settings are not shown on the page.' }, { 'a.b.c': 'Le impostazioni non sono mostrate nella pagina.' })).toEqual([])
  })

  it.each(['en.json', 'it.json'])('%s has no text with a bar at an end', (file) => {
    expect(barAtAnEnd(read(file))).toEqual([])
  })

  it('has English in en.json and Italian in it.json', () => {
    expect(swapped(read('en.json'), read('it.json'))).toEqual([])
  })
})
