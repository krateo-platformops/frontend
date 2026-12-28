import { IntlMessageFormat } from 'intl-messageformat'
import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * The showback sentences that name a month take it as ONE date argument (`{month, date, ::yyyyMMMM}`, the month as epoch
 * milliseconds) so the month is written in the viewer's language. Each is the sentence it replaces, word for word, with
 * only that placeholder changed; the old keys stay for charts that still send a name.
 */
const PAIRS = [
  'app.showback.tenant.detail.subtitle',
  'app.showback.tenant.detail.subtitle-blueprint',
  'app.showback.tenant.empty.subtitle',
  'app.showback.tenant.total-for',
  'app.showback.usage.empty.subtitle',
  'app.showback.usage.no-priced-rows.title',
] as const

const catalogs = { en: en as Record<string, string>, it: it_ as Record<string, string> }
// The 15th at 12:00 UTC: the same calendar month in every time zone from UTC-12 to UTC+14.
const DEC_15 = Date.UTC(2026, 11, 15, 12)
const say = (lang: 'en' | 'it', key: string, values: Record<string, unknown>) => new IntlMessageFormat(catalogs[lang][key], lang).format(values)

describe('the showback month keys', () => {
  it.each(PAIRS)('%s-month is the old sentence with the month as a formatted date, in both languages', (key) => {
    for (const lang of ['en', 'it'] as const) {
      expect(catalogs[lang][`${key}-month`]).toBe(catalogs[lang][key].replace('{month}', '{month, date, ::yyyyMMMM}'))
    }
  })

  it('writes the month in the viewer’s language, from the 15th at 12:00 UTC', () => {
    expect(say('en', 'app.showback.tenant.total-for-month', { month: DEC_15 })).toBe('Total for December 2026')
    expect(say('it', 'app.showback.tenant.total-for-month', { month: DEC_15 })).toBe('Totale per dicembre 2026')
    expect(say('en', 'app.showback.usage.no-priced-rows.title-month', { month: DEC_15 })).toBe('No priced rows for December 2026')
    expect(say('it', 'app.showback.usage.no-priced-rows.title-month', { month: DEC_15 })).toBe('Nessuna riga con prezzo per dicembre 2026')
  })
})
