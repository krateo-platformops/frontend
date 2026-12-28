import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/** The second line of a suggested service in the alert form: its shape picks the words, the counts agree with their number, in both languages. */
const KEY = 'app.alerts.create.where-service-note'
const say = async (lang: 'en' | 'it', params: MessageParams) => {
  await setLocale(lang)

  return resolveMessage(KEY, { params, source: 'app' })
}

describe('the alert form service note', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    ['logs', 1, 0, '1 log line in the last hour', '1 riga di log nell’ultima ora'],
    ['logs', 2, 0, '2 log lines in the last hour', '2 righe di log nell’ultima ora'],
    ['spans', 0, 1, '1 span in the last hour', '1 span nell’ultima ora'],
    ['spans', 0, 2, '2 spans in the last hour', '2 span nell’ultima ora'],
    ['both', 1, 2, '1 log line · 2 spans in the last hour', '1 riga di log · 2 span nell’ultima ora'],
    ['both', 2, 1, '2 log lines · 1 span in the last hour', '2 righe di log · 1 span nell’ultima ora'],
    ['none', 0, 0, 'In the last hour', 'Nell’ultima ora'],
  ] as const)('%s, logs %s, spans %s', async (shape, logs, spans, en, it) => {
    expect(await say('en', { logs, shape, spans })).toBe(en)
    expect(await say('it', { logs, shape, spans })).toBe(it)
  })
})
