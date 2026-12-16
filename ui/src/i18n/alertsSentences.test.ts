import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * The detail page's three alert sentences are each ONE message over the alert's own numbers and names
 * (select and plural nested in both languages): the words are the catalog's, so EN and IT must both read
 * as a sentence for real alerts, not only parse. Each case is a real shape the chart sends.
 */
const say = async (lang: 'en' | 'it', key: string, params: MessageParams) => {
  await setLocale(lang)
  return resolveMessage(key, { params, source: 'app' })
}

const FIRES = 'app.alerts.detail.fires-when'
const EVERY = 'app.alerts.detail.every'
const WATCHES = 'app.alerts.detail.watches'

const NONE = { agg_raw: '', cmp_raw: '', per: 'none', rows: 'logs', share: 'no', span_n: 0, span_raw: '', span_unit: 'none', t: '', tmax: '', windows: 1 }

describe('the alert detail sentences, in both languages', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    [{ ...NONE, agg: 'avg', cmp: 'above', metric: 'http_requests', span_n: 5, span_unit: 'm', subject: 'metric', t: '0.8', windows: 3 },
      'the average of http_requests over 5 minutes is at least 0.8, 3 intervals in a row',
      'la media di http_requests in 5 minuti è almeno 0.8, 3 intervalli consecutivi'],
    [{ ...NONE, cmp: 'between', rows: 'logs', span_raw: '15m', span_unit: 'raw', subject: 'count', t: '1', tmax: '10' },
      'the number of log lines over 15m is between 1 and 10',
      'il numero di righe di log in 15m è tra 1 e 10'],
    [{ ...NONE, agg: 'p95', cmp: 'below', rows: 'spans', span_n: 1, span_unit: 'h', subject: 'value', t: '200', windows: 2 },
      'the 95th percentile of a value read from matching spans over 1 hour is less than 200, 2 intervals in a row',
      'il 95º percentile di un valore letto dagli span corrispondenti in 1 ora è meno di 200, 2 intervalli consecutivi'],
  ])('fires-when %#', async (params, en, it) => {
    expect(await say('en', FIRES, params)).toBe(en)
    expect(await say('it', FIRES, params)).toBe(it)
  })

  it.each([
    [{ n: 1, raw: '', unit: 'm' }, 'every minute', 'ogni minuto'],
    [{ n: 6, raw: '', unit: 'h' }, 'every 6 hours', 'ogni 6 ore'],
    [{ n: 0, raw: '*/5 * * * *', unit: 'raw' }, 'every */5 * * * *', 'ogni */5 * * * *'],
  ])('every %#', async (params, en, it) => {
    expect(await say('en', EVERY, params)).toBe(en)
    expect(await say('it', EVERY, params)).toBe(it)
  })

  it.each([
    [{ kind: 'metric', name: 'cpu', signal: 'metric', signal_raw: '', where: '' }, 'the metric cpu', 'la metrica cpu'],
    [{ kind: 'all', name: '', signal: 'logs', signal_raw: '', where: '' }, 'all logs', 'tutti i log'],
    [{ kind: 'filtered', name: '', signal: 'logs', signal_raw: '', where: 'level=error' }, 'logs where level=error', 'log dove level=error'],
  ])('watches %#', async (params, en, it) => {
    expect(await say('en', WATCHES, params)).toBe(en)
    expect(await say('it', WATCHES, params)).toBe(it)
  })
})
