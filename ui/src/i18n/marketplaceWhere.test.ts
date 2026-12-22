import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * Where a Marketplace blueprint's result runs (card line, entry-page row). The chart sends the brand names joined as ONE parameter ("none" when
 * there are none) and "any cluster" as "true"/"false"; the message builds the sentence, so only "Any cluster" changes with the language.
 */
const say = async (lang: 'en' | 'it', key: string, params: MessageParams) => {
  await setLocale(lang)
  return resolveMessage(key, { params, source: 'app' })
}

const CARD = 'app.marketplace.card.version-where'
const ROW = 'app.marketplace.detail.where-value'

describe('the Marketplace Where texts, in both languages', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    [{ any: 'false', names: 'none', version: 'v1.2.0' }, 'v1.2.0', 'v1.2.0'],
    [{ any: 'false', names: 'AWS', version: 'v1.2.0' }, 'v1.2.0 · AWS', 'v1.2.0 · AWS'],
    [{ any: 'false', names: 'AWS, Google Cloud', version: 'v1.2.0' }, 'v1.2.0 · AWS, Google Cloud', 'v1.2.0 · AWS, Google Cloud'],
    [{ any: 'true', names: 'none', version: 'v1.2.0' }, 'v1.2.0 · Any cluster', 'v1.2.0 · Qualsiasi cluster'],
    [{ any: 'true', names: 'GitHub', version: 'v1.2.0' }, 'v1.2.0 · GitHub · Any cluster', 'v1.2.0 · GitHub · Qualsiasi cluster'],
  ])('card line %#', async (params, en, it) => {
    expect(await say('en', CARD, params)).toBe(en)
    expect(await say('it', CARD, params)).toBe(it)
  })

  it.each([
    [{ any: 'false', names: 'none' }, '', ''],
    [{ any: 'false', names: 'AWS, Google Cloud' }, 'AWS, Google Cloud', 'AWS, Google Cloud'],
    [{ any: 'true', names: 'none' }, 'Any cluster', 'Qualsiasi cluster'],
    [{ any: 'true', names: 'AWS' }, 'AWS, Any cluster', 'AWS, Qualsiasi cluster'],
  ])('entry row %#', async (params, en, it) => {
    expect(await say('en', ROW, params)).toBe(en)
    expect(await say('it', ROW, params)).toBe(it)
  })

  it('CONTROL: a key the catalog does not have falls back to the text the chart wrote, in both languages', async () => {
    for (const lang of ['en', 'it'] as const) {
      await setLocale(lang)
      expect(resolveMessage('app.marketplace.where.mars-cloud', { literal: 'v1.2.0 · AWS', params: {}, source: 'app' })).toBe('v1.2.0 · AWS')
    }
  })
})
