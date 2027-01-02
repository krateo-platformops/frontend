import { beforeAll, describe, expect, it } from 'vitest'

import en from './en.json'
import { loadCatalog } from './i18n'
import it_ from './it.json'
import { resolveMessage } from './resolve'

beforeAll(async () => { await loadCatalog('it') })

/** The audit page's sentences for a chosen period: whole local days as milliseconds, written by the browser with their year. */
const from = new Date(2025, 11, 1, 0, 0, 0).getTime()
const to = new Date(2025, 11, 20, 23, 59, 59).getTime()
const say = (key: string, locale: 'en' | 'it', params: Record<string, string | number> = {}) => resolveMessage(`app.audit.${key}`, { locale, params })

describe('the audit page names a chosen period', () => {
  it('with both days and the year, in the viewer’s own days', () => {
    expect(say('stats.detail-period', 'en', { from, to })).toBe('from Dec 1, 2025 to Dec 20, 2025')
    expect(say('stats.detail-period', 'it', { from, to })).toBe('dal 1 dic 2025 al 20 dic 2025')
  })

  it('in the count, for one record, many, with filters and over the 200 shown', () => {
    const count = (total: number, filtered: string, over: string) => say('note.summary-period', 'it', { caveat: 'none', count: total, filtered, from, over, to })
    expect(count(1, 'true', 'false')).toBe('1 record corrisponde a questi filtri dal 1 dic 2025 al 20 dic 2025.')
    expect(count(3412, 'false', 'true')).toBe('3.412 record dal 1 dic 2025 al 20 dic 2025; sono mostrati gli ultimi 200.')
  })

  it('and says why a period that is too long was not read, with the size of a file', () => {
    expect(say('note.period-too-long', 'it', { max: 10000 })).toBe('Scegli al massimo 31 giorni, o di più per una persona o un oggetto. Un file contiene al massimo 10.000 record: per un’ispezione restringi il periodo, la persona o l’oggetto.')
    expect(say('note.period-too-long', 'en', { max: 10000 })).toContain('at most 10,000 records')
  })

  // The page promises nothing it cannot show: no sentence about a period calls the records or the file complete or a proof.
  it('never promises completeness', () => {
    const texts = [en, it_].flatMap((catalog) => Object.entries(catalog as Record<string, string>).filter(([key]) => /^app\.audit\..*period/.test(key)))
    expect(texts.length).toBeGreaterThan(30)
    expect(texts.filter(([, text]) => /\b(complete|evidence|audit-proof|complet[oi]|prova|a prova di)\b/i.test(text))).toEqual([])
  })
})
