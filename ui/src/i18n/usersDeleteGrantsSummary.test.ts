import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/** The grants sentence of the "Delete user" confirmation: each part appears only when it has something to say, and with no grants at all one plain sentence. */
const KEY = 'app.settings.users.delete-confirm-grants-summary'
const say = async (lang: 'en' | 'it', params: MessageParams) => {
  await setLocale(lang)
  return resolveMessage(KEY, { params, source: 'app' })
}
const base = { kept: 'team-b-readers', removed: 'ada-admin', user: 'Ada' }
const LAST_EN = 'Rights Ada holds through a group or another grant are not changed here.'
const LAST_IT = 'I diritti che Ada ha tramite un gruppo o un’altra concessione non vengono modificati qui.'

describe('the Delete user grants sentence, in both languages', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    [{ keptAny: 'no', nothingAny: 'no', removedAny: 'yes' }, 'Grants deleted with Ada: ada-admin. ', 'Concessioni eliminate insieme a Ada: ada-admin. '],
    [{ keptAny: 'yes', nothingAny: 'no', removedAny: 'no' }, 'Kept, because other subjects are in them: team-b-readers. ', 'Mantenute, perché ci sono altri soggetti: team-b-readers. '],
    [
      { keptAny: 'yes', nothingAny: 'no', removedAny: 'yes' },
      'Grants deleted with Ada: ada-admin. Kept, because other subjects are in them: team-b-readers. ',
      'Concessioni eliminate insieme a Ada: ada-admin. Mantenute, perché ci sono altri soggetti: team-b-readers. ',
    ],
    [{ keptAny: 'no', nothingAny: 'yes', removedAny: 'no' }, 'No grants are deleted with Ada. ', 'Insieme a Ada non viene eliminata nessuna concessione. '],
    // No flag set (a value not there, or none of the three): every other branch is empty, so only the last sentence is shown, never a false one.
    [{ keptAny: 'no', nothingAny: 'no', removedAny: 'no' }, '', ''],
  ])('flags %#', async (flags, en, it) => {
    expect(await say('en', { ...base, ...flags })).toBe(`${en}${LAST_EN}`)
    expect(await say('it', { ...base, ...flags })).toBe(`${it}${LAST_IT}`)
  })
})
