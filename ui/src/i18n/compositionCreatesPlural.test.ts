import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * The line under a composition that says what its blueprint creates, and how many of those exist so far: the count is a plural in both
 * languages, with a sentence of its own for none. The chart passes `existing` as a number; a text that is a number reads the same.
 */
const KEYS = ['app.compositions.creates.known', 'app.compositions.creates.known-some-unreadable'] as const
const say = async (lang: 'en' | 'it', key: (typeof KEYS)[number], params: MessageParams) => {
  await setLocale(lang)

  return resolveMessage(key, { params, source: 'app' })
}
const params = (existing: number | string): MessageParams => ({ existing, list: '2 apps/Deployment', total: 2, unreadable: 3 })

const CASES = [
  [0, 'None exist so far.', 'Finora non ne esiste nessuna.'],
  [1, '1 exists so far.', 'Finora ne esiste 1.'],
  [2, '2 exist so far.', 'Finora ne esistono 2.'],
] as const

describe('the "exist so far" count of a composition\'s resources', () => {
  afterEach(async () => { await setLocale('en') })

  describe.each(KEYS)('%s', (key) => {
    it.each(CASES)('existing %s, as a number', async (existing, en, it_) => {
      expect(await say('en', key, params(existing))).toContain(`: 2 apps/Deployment. ${en}`)
      expect(await say('it', key, params(existing))).toContain(`: 2 apps/Deployment. ${it_}`)
    })

    it.each(CASES)('existing %s, as a text', async (existing, en, it_) => {
      expect(await say('en', key, params(String(existing)))).toContain(`: 2 apps/Deployment. ${en}`)
      expect(await say('it', key, params(String(existing)))).toContain(`: 2 apps/Deployment. ${it_}`)
    })
  })

  it('the unreadable-lines sentence still follows, with its own plural', async () => {
    expect(await say('en', KEYS[1], params(1))).toMatch(/1 exists so far\. The portal can’t read 3 lines of what it says it creates\.$/)
    expect(await say('it', KEYS[1], params(1))).toMatch(/Finora ne esiste 1\. Il portale non riesce a leggere 3 righe di ciò che dichiara di creare\.$/)
  })
})
