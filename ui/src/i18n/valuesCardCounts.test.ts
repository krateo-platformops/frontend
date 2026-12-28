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
const FORMS = { number: (count: number) => count, text: (count: number) => String(count) }

describe('the values card sentence, agreeing with its counts', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    ['number', 1, 1, '1 of 13 with a known default was changed · 1 more is set, without a known default', '1 su 13 con un valore predefinito noto è stato modificato · un altro è impostato, senza un valore predefinito noto'],
    ['number', 2, 2, '2 of 13 with a known default were changed · 2 more are set, without a known default', '2 su 13 con un valore predefinito noto sono stati modificati · altri 2 sono impostati, senza un valore predefinito noto'],
    ['number', 1, 2, '1 of 13 with a known default was changed · 2 more are set, without a known default', '1 su 13 con un valore predefinito noto è stato modificato · altri 2 sono impostati, senza un valore predefinito noto'],
    ['number', 2, 1, '2 of 13 with a known default were changed · 1 more is set, without a known default', '2 su 13 con un valore predefinito noto sono stati modificati · un altro è impostato, senza un valore predefinito noto'],
    ['text', 1, 1, '1 of 13 with a known default was changed · 1 more is set, without a known default', '1 su 13 con un valore predefinito noto è stato modificato · un altro è impostato, senza un valore predefinito noto'],
    ['text', 2, 2, '2 of 13 with a known default were changed · 2 more are set, without a known default', '2 su 13 con un valore predefinito noto sono stati modificati · altri 2 sono impostati, senza un valore predefinito noto'],
  ] as const)('%s: changed %s, set %s', async (form, changed, set, en, it) => {
    const as = FORMS[form]
    const params = { changed: as(changed), set: as(set), total: as(13) }
    expect(await say('en', BOTH, params)).toBe(en)
    expect(await say('it', BOTH, params)).toBe(it)
  })

  it.each([
    ['number', 1, '1 setting is set, without a known default', '1 impostazione ha un valore, senza un valore predefinito noto'],
    ['number', 2, '2 settings are set, without a known default', '2 impostazioni hanno un valore, senza un valore predefinito noto'],
    ['text', 1, '1 setting is set, without a known default', '1 impostazione ha un valore, senza un valore predefinito noto'],
    ['text', 2, '2 settings are set, without a known default', '2 impostazioni hanno un valore, senza un valore predefinito noto'],
  ] as const)('only set, %s: %s', async (form, set, en, it) => {
    expect(await say('en', SET_ONLY, { set: FORMS[form](set) })).toBe(en)
    expect(await say('it', SET_ONLY, { set: FORMS[form](set) })).toBe(it)
  })

  it.each([
    ['number', 1, '1 of 13 differs from the default', '1 su 13 differisce dal valore predefinito'],
    ['number', 2, '2 of 13 differ from the default', '2 su 13 differiscono dal valore predefinito'],
    ['text', 1, '1 of 13 differs from the default', '1 su 13 differisce dal valore predefinito'],
    ['text', 2, '2 of 13 differ from the default', '2 su 13 differiscono dal valore predefinito'],
  ] as const)('only changed, %s: %s', async (form, changed, en, it) => {
    const params = { changed: FORMS[form](changed), total: FORMS[form](13) }
    expect(await say('en', DIFFER, params)).toBe(en)
    expect(await say('it', DIFFER, params)).toBe(it)
  })
})
