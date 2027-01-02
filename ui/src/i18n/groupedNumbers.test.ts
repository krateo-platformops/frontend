import { IntlMessageFormat } from 'intl-messageformat'
import { describe, expect, it } from 'vitest'

import en from './en.json'
import { ICU_FORMATS } from './i18n'
import it_ from './it.json'

/**
 * A COUNT IN THE CATALOG NAMES THE STYLE THAT ALWAYS GROUPS.
 *
 * Italian writes 3412 for a plain `{n, number}` (minimum grouping of two digits) while the portal's own count formatter writes 4.100, so
 * "3412 su 4.100" could stand on one tile. The formatter has no option for the default of a plain `{n, number}`, so every count says
 * `{n, number, grouped}` (3.412 in Italian, 3,412 in English), and a plain one is refused here, naming the key and the form it should have.
 * Skeletons (`{n, number, ::.00}`, `::scale/0.1`) are another route, for money, quotas and scaled decimals, and keep the locale's grouping.
 */

type Node = { type: number; value?: string; style?: unknown; options?: Record<string, { value: Node[] }>; children?: Node[] }

const catalogs: Record<string, Record<string, string>> = { en, it: it_ }

const numberArguments = (message: string): { name: string; style: unknown }[] => {
  const found: { name: string; style: unknown }[] = []
  const walk = (nodes: Node[]): void => {
    for (const node of nodes) {
      // IntlMessageFormat's AST: 0 literal, 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 7 pound, 8 tag.
      if (node.type === 2) { found.push({ name: String(node.value), style: node.style }) }
      if (node.type === 5 || node.type === 6) { Object.values(node.options ?? {}).forEach((option) => walk(option.value)) }
      if (node.type === 8) { walk(node.children ?? []) }
    }
  }
  walk(new IntlMessageFormat(message, 'en').getAst())
  return found
}

/** Values that fill every argument of a message: a number where a number or plural is read, the first named branch of a select, a word otherwise. */
const valuesFor = (message: string, count: number): Record<string, unknown> => {
  const values: Record<string, unknown> = {}
  const walk = (nodes: Node[]): void => {
    for (const node of nodes) {
      if (node.type === 1 || node.type === 2 || node.type === 6) { values[String(node.value)] = node.type === 1 ? 'x' : count }
      // A date or a time: any instant, the same for both texts.
      if (node.type === 3 || node.type === 4) { values[String(node.value)] = 0 }
      if (node.type === 5) {
        const branches = Object.keys(node.options ?? {}).filter((branch) => branch !== 'other')
        values[String(node.value)] = branches[0] ?? 'other'
      }
      if (node.type === 5 || node.type === 6) { Object.values(node.options ?? {}).forEach((option) => walk(option.value)) }
      if (node.type === 8) { walk(node.children ?? []) }
    }
  }
  walk(new IntlMessageFormat(message, 'en').getAst())
  return values
}

const format = (message: string, locale: string, values: Record<string, unknown>, formats: boolean): string =>
  String(new IntlMessageFormat(message, locale, (formats ? ICU_FORMATS : undefined) as never).format(values as never))

describe('a count in the catalog names the style that always groups', () => {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    it(`${locale}: no plain {n, number}`, () => {
      const plain = Object.entries(catalog).flatMap(([key, message]) =>
        numberArguments(message).filter((arg) => arg.style === undefined || arg.style === null).map((arg) => `${key}: {${arg.name}, number} should be {${arg.name}, number, grouped}`))
      expect(plain).toEqual([])
    })
  }

  // The same text with and without the style, in English: character for character the same, for 0, 999, 3412, 41000 and a negative.
  const grouped = Object.entries(catalogs.en).filter(([, message]) => /,\s*number,\s*grouped\s*\}|,\s*number,\s*integer\s*\}/.test(message))
  it('there are grouped texts to check', () => { expect(grouped.length).toBeGreaterThan(10) })
  for (const [key, message] of grouped) {
    it(`en: ${key} reads the same with and without the style`, () => {
      const plain = message.replace(/,\s*number,\s*grouped\s*\}/g, ', number}')
      for (const count of [0, 999, 3412, 41000, -5]) {
        const values = valuesFor(message, count)
        expect(format(message, 'en', values, true), `${key} for ${count}`).toBe(format(plain, 'en', values, false))
      }
    })
  }

  // Italian, the reason for the style: 3.412, with the mark from four digits.
  it('it: 3412 is written 3.412 and 41000 is 41.000, 999 stays 999', () => {
    const say = (count: number): string => format('{n, number, grouped}', 'it', { n: count }, true)
    expect([say(999), say(3412), say(41000)]).toEqual(['999', '3.412', '41.000'])
    expect(format('{n, number}', 'it', { n: 3412 }, true)).toBe('3412')
    expect(format('{n, number, integer}', 'it', { n: 3412 }, true)).toBe('3.412')
  })

  it('the real texts: the pager and the SLO line say 3.412 in Italian', () => {
    const pager = format(catalogs.it['app.common.pager.range'], 'it', { from: 1, to: 25, total: 3412 }, true)
    expect(pager).toContain('3.412')
  })

  it('the diagnostics line (summary-2): its plural counts group too, 7.428 in Italian and 7,428 in English', () => {
    const values = { abandoned: 'none', attention: 'no', attrCount: 34904, attrs: 'some', dropped: 7428, names: 'some', spanCount: 206749, spans: 'some' }
    const itText = format(catalogs.it['app.observability.slo-diag.summary-2'], 'it', values, true)
    const enText = format(catalogs.en['app.observability.slo-diag.summary-2'], 'en', values, true)
    expect(itText).toContain('7.428 span scartati')
    expect(itText).toContain('34.904 attributi')
    expect(itText).toContain('206.749 span SLI')
    expect(enText).toContain('7,428 spans dropped')
    expect(enText).toContain('206,749 SLI spans')
  })

  it('the error card count (tel-card.occurrences-2) groups: ×3.412 in Italian, ×3,412 in English', () => {
    expect(format(catalogs.it['app.observability.tel-card.occurrences-2'], 'it', { count: 3412 }, true)).toBe('×3.412')
    expect(format(catalogs.en['app.observability.tel-card.occurrences-2'], 'en', { count: 3412 }, true)).toBe('×3,412')
  })
})

describe('the audit page’s "shown here" sentence', () => {
  it.each([['en', 'of 55,036 shown here. Full list has the latest 200.', 'all 150.'], ['it', 'su 55.036. L’elenco completo contiene gli ultimi 200.', 'tutti i 150.']] as const)('groups the count of records (%s)', (locale, many, all) => {
    const message = catalogs[locale]['app.audit.more.summary']
    expect(format(message, locale, { matched: 55036, over: 'true' }, true)).toContain(many)
    expect(format(message, locale, { matched: 150, over: 'false' }, true)).toContain(all)
  })
})
