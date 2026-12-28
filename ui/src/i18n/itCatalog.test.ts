import { IntlMessageFormat } from 'intl-messageformat'
import { beforeAll, describe, expect, it } from 'vitest'

import en from './en.json'
import { loadCatalog } from './i18n'
import it_ from './it.json'
import { resolveMessage } from './resolve'

// The browser's language is fetched before the first paint in the app (startup.ts); the tests that start in Italian do the same.
beforeAll(async () => { await loadCatalog('it') })

/**
 * THE ITALIAN CATALOG IS A SAFE TRANSLATION OF THE ENGLISH ONE (issue #317, X2).
 *
 * `it.json` is PARTIAL on purpose: a key it lacks falls back to English (./resolve, step 2), so
 * the catalog can grow in reviewed pieces. What it may never do is drift from English in the parts a
 * translator must not touch. A message's STRUCTURE is its arguments (`{count}`), their kind (plain,
 * plural, select), the branches of a plural or select, and the elements a rich message carries.
 * Only the words between them are the translator's. A dropped or renamed argument shows on a
 * screen as a missing value, or throws, so it is refused here rather than found there.
 */

type Ast = ReturnType<IntlMessageFormat['getAst']>

const kindOfPlural = (pluralType: string | undefined): string => (pluralType === 'ordinal' ? 'ordinal' : 'plural')

/** Every argument in a message, as `name:kind[:branch,branch]`, sorted: the message's structure. */
const structureOf = (message: string): string[] => {
  const out: string[] = []
  const walk = (nodes: Ast): void => {
    for (const node of nodes) {
      // IntlMessageFormat's AST: 0 literal, 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 7 pound, 8 tag.
      const type = Number(node.type)
      if (type === 0 || type === 7) { continue }
      const { value } = node as { value: string }
      if (type === 5 || type === 6) {
        const { options, pluralType } = node as unknown as { options: Record<string, { value: Ast }>; pluralType?: string }
        const kind = type === 5 ? 'select' : kindOfPlural(pluralType)
        // A plural and an ordinal ("3 items", "3rd") are different kinds of argument: each language has its own categories for them.
        out.push(`${value}:${kind}:${Object.keys(options).sort().join(',')}`)
        for (const option of Object.values(options)) { walk(option.value) }
      } else if (type === 8) {
        out.push(`<${value}>`)
        walk((node as unknown as { children: Ast }).children)
      } else {
        out.push(`${value}:${type}`)
      }
    }
  }
  walk(new IntlMessageFormat(message, 'en').getAst())
  return out.sort()
}

// Plural and ordinal branches that only one language has (English: one/other, st/nd/rd/th; Italian: other, or one/many)
// are not drift, so compare arguments and kinds, and branches only for select (whose keys are data, not grammar).
const comparable = (message: string): string[] => structureOf(message).map((entry) => entry.replace(/:(plural|ordinal):.*/, ':$1'))

const italian = it_ as Record<string, string>
const enCatalog = en as Record<string, string>

// A message that shows operator-written text carries it once per language, as two parameters: `text` (the default) and `text_it`
// (what the operator wrote in Italian). In the Italian catalog an argument named `<name>_it` is the slot English calls `<name>`, so it is
// compared as that name. The rule is by name, not by key.
const comparableIt = (key: string): string[] => comparable(italian[key]).map((entry) => entry.replace(/^([^:<]+)_it(?=:)/, '$1')).sort()

describe('the Italian catalog', () => {
  it('has only keys English has', () => {
    expect(Object.keys(italian).filter((key) => !(key in enCatalog))).toEqual([])
  })

  it('translates something, and every entry is a non-empty string that parses as ICU', () => {
    expect(Object.keys(italian).length).toBeGreaterThan(3)
    for (const [key, value] of Object.entries(italian)) {
      expect(typeof value, key).toBe('string')
      expect(value.length, key).toBeGreaterThan(0)
      expect(() => new IntlMessageFormat(value, 'it'), key).not.toThrow()
    }
  })

  it('keeps every argument, its kind and its select branches exactly as English has them', () => {
    const drift = Object.keys(italian)
      .filter((key) => key in enCatalog)
      .filter((key) => JSON.stringify(comparableIt(key)) !== JSON.stringify(comparable(enCatalog[key])))
      .map((key) => `${key}: en ${JSON.stringify(comparable(enCatalog[key]))} vs it ${JSON.stringify(comparableIt(key))}`)
    expect(drift).toEqual([])
  })

  // The product noun is untranslated, like Blueprint: "composition" (feminine, invariable: la composition,
  // le composition). The ordinary Italian word for the same thing split the catalog in two (a header read
  // "Crea la composition" above "la tua composizione"). A key that really means composing something else
  // (a chart's composition, a page's) may be listed here with its reason; none does today.
  const ORDINARY_COMPOSIZIONE = new Set<string>([])

  it('writes the product noun as "composition", never "composizione"', () => {
    const split = Object.entries(italian)
      .filter(([key, value]) => /\bcomposizion[ei]\b/i.test(value) && !ORDINARY_COMPOSIZIONE.has(key))
      .map(([key]) => key)
    expect(split).toEqual([])
  })

  it('writes its accents: no "gia", "puo" or "perche"', () => {
    // Words that exist only with their accent. "e" for "è" can't be told from the conjunction, so it isn't here.
    const bare = /\b(?:affinche|autorita|cioe|cosi|dovra|finche|gia|identita|modalita|perche|piu|poiche|possibilita|potra|proprieta|puo|quantita|sara|verra)\b/iu
    expect(bare.test('Il tipo e gia in uso')).toBe(true)
    expect(Object.entries(italian).filter(([, value]) => bare.test(value)).map(([key]) => key)).toEqual([])
  })

  it('writes "è" before a state: no "l’eliminazione e disattivata"', () => {
    // "e" alone is the conjunction, but between a singular noun and one of these words it can only be the verb.
    const bare = /(?:zione|sione|mento|nome|tipo|gruppo|utente|account|blueprint|cluster|Secret|quello|questo) e (?:stat[oa]|gi[aà]|disattivat[oa]|disabilitat[oa]|disponibile|installat[oa]|protett[oa]|obbligatori[oa]|scadut[oa]|in uso)\b/u
    expect(bare.test('quindi l’eliminazione e disattivata')).toBe(true)
    expect(bare.test('quindi l’eliminazione è disattivata')).toBe(false)
    expect(Object.entries(italian).filter(([, value]) => bare.test(value)).map(([key]) => key)).toEqual([])
  })

  describe('partial: a key it lacks falls back to English', () => {
    const missing = Object.keys(enCatalog).find((key) => !(key in italian))

    it('shows the Italian text for a key it has', () => {
      const translated = Object.keys(italian).find((key) => italian[key] !== enCatalog[key]) ?? ''
      expect(resolveMessage(translated, { locale: 'it', params: {} })).toBe(italian[translated])
      expect(translated).not.toBe('')
    })

    it('shows the English text for a key it lacks, while any key is still untranslated', () => {
      // Once the catalog is complete there is nothing to fall back from, and this stops asserting.
      if (missing === undefined) { return }
      expect(resolveMessage(missing, { locale: 'it', params: {} })).toBe(resolveMessage(missing, { locale: 'en', params: {} }))
    })
  })
})

describe('the structure comparison', () => {
  const same = (english: string, italianText: string) => JSON.stringify(comparable(english)) === JSON.stringify(comparable(italianText))

  it('lets each language use its own plural and ordinal categories', () => {
    expect(same('{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}} {when}', '{n, selectordinal, other {#°}} {when}')).toBe(true)
    expect(same('{n, plural, one {# item} other {# items}}', '{n, plural, one {# voce} many {# di voci} other {# voci}}')).toBe(true)
  })

  it('still catches a missing argument, a renamed one, a changed kind and a changed select branch', () => {
    expect(same('{n, selectordinal, other {#th}} {when}', '{n, selectordinal, other {#°}}')).toBe(false)
    expect(same('{n, selectordinal, other {#th}} {when}', '{n, selectordinal, other {#°}} {quando}')).toBe(false)
    expect(same('{n, selectordinal, other {#th}}', '{n, plural, other {#}}')).toBe(false)
    expect(same('{s, select, a {A} other {B}}', '{s, select, a {A} c {C} other {B}}')).toBe(false)
  })
})
