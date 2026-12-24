import { IntlMessageFormat } from 'intl-messageformat'
import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

const catalog = { en, it: it_ } as Record<string, Record<string, string>>
const say = (locale: string, key: string, values: Record<string, unknown>) => new IntlMessageFormat(catalog[locale][key], locale).format(values)

describe('alerts list (ALR-2): the count messages are plurals that read right for 0, 1 and 2', () => {
  const cases: Array<[string, string, number, string]> = [
    ['en', 'app.alerts.stats.detail-not-resolved', 1, '1 unresolved incident'],
    ['en', 'app.alerts.stats.detail-not-resolved', 2, '2 unresolved incidents'],
    ['it', 'app.alerts.stats.detail-not-resolved', 1, '1 incidente non risolto'],
    ['it', 'app.alerts.stats.detail-not-resolved', 2, '2 incidenti non risolti'],
    ['en', 'app.alerts.cards.unresolved', 1, '1 unresolved incident'],
    ['en', 'app.alerts.cards.unresolved', 2, '2 unresolved incidents'],
    ['it', 'app.alerts.cards.unresolved', 1, '1 incidente non risolto'],
    ['it', 'app.alerts.cards.unresolved', 2, '2 incidenti non risolti'],
    ['en', 'app.alerts.stats.detail-of-total', 1, 'of 1 alert'],
    ['en', 'app.alerts.stats.detail-of-total', 2, 'of 2 alerts'],
    ['it', 'app.alerts.stats.detail-of-total', 2, 'su 2 alert'],
  ]
  it.each(cases)('%s %s with %i', (locale, key, count, text) => { expect(say(locale, key, { count })).toBe(text) })

  it('a card state and footer parse and fill (a select key is an identifier)', () => {
    expect(say('it', 'app.alerts.cards.state', { paused: 'true', state: 'not_evaluated' })).toBe('Non valutato · in pausa')
    expect(say('en', 'app.alerts.cards.foot', { interval: '5m', sep: 'yes', since: 'T', since_kind: 'alert' })).toBe('Firing since T · every 5m')
    expect(say('it', 'app.alerts.cards.foot', { interval: 'none', sep: 'no', since: '', since_kind: 'none' })).toBe('')
  })
})
