import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/** The values card's counts agree with their number, in both languages, also when the chart hands the count over as text ("1"). */
const say = async (lang: 'en' | 'it', key: string, params: MessageParams) => {
  await setLocale(lang)
  return resolveMessage(key, { params, source: 'app' })
}
const BOTH = 'app.compositions.values.differ-and-set'
const DIFFER = 'app.compositions.values.differ'
const SET_ONLY = 'app.compositions.values.set-only'

describe('the values card sentence, agreeing with its counts', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    [1, 1, '1 of 13 with a known default was changed · 1 more is set, without a known default', '1 su 13 con un default noto è stato modificato · un altro è impostato, senza un default noto'],
    [2, 2, '2 of 13 with a known default were changed · 2 more are set, without a known default', '2 su 13 con un default noto sono stati modificati · altri 2 sono impostati, senza un default noto'],
    [1, 2, '1 of 13 with a known default was changed · 2 more are set, without a known default', '1 su 13 con un default noto è stato modificato · altri 2 sono impostati, senza un default noto'],
    [2, 1, '2 of 13 with a known default were changed · 1 more is set, without a known default', '2 su 13 con un default noto sono stati modificati · un altro è impostato, senza un default noto'],
  ])('changed %s, set %s: as numbers and as text', async (changed, set, en, it) => {
    for (const as of [(n: number) => n, (n: number) => String(n)]) {
      expect(await say('en', BOTH, { changed: as(changed), set: as(set), total: as(13) })).toBe(en)
      expect(await say('it', BOTH, { changed: as(changed), set: as(set), total: as(13) })).toBe(it)
    }
  })

  it.each([
    [1, '1 setting is set, without a known default', '1 impostazione è valorizzata, senza un default noto'],
    [2, '2 settings are set, without a known default', '2 impostazioni sono valorizzate, senza un default noto'],
  ])('only set: %s, as a number and as text', async (set, en, it) => {
    for (const as of [(n: number) => n, (n: number) => String(n)]) {
      expect(await say('en', SET_ONLY, { set: as(set) })).toBe(en)
      expect(await say('it', SET_ONLY, { set: as(set) })).toBe(it)
    }
  })

  it.each([
    [1, '1 of 13 differs from the default', '1 su 13 differisce dal default'],
    [2, '2 of 13 differ from the default', '2 su 13 differiscono dal default'],
  ])('only changed: %s, as a number and as text', async (changed, en, it) => {
    for (const as of [(n: number) => n, (n: number) => String(n)]) {
      expect(await say('en', DIFFER, { changed: as(changed), total: as(13) })).toBe(en)
      expect(await say('it', DIFFER, { changed: as(changed), total: as(13) })).toBe(it)
    }
  })
})
