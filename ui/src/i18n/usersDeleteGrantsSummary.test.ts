import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/** The grants sentence of the "Delete user" confirmation: each part appears only when it has something to say, and with no grants at all one plain sentence. */
const KEY = 'app.settings.users.delete-confirm-grants-summary'
const say = async (lang: 'en' | 'it', params: MessageParams) => {
  await setLocale(lang)
  return resolveMessage(KEY, { params, source: 'app' })
}
const base = { kept: 'team-b-readers', removed: 'ada-admin', user: 'Ada' }

describe('the Delete user grants sentence, in both languages', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    [
      { keptAny: 'no', removedAny: 'yes' },
      'Access grants deleted with Ada: ada-admin. Rights Ada holds through a group or another grant are not changed here.',
      'Permessi di accesso eliminati insieme a Ada: ada-admin. I diritti che Ada ha tramite un gruppo o un altro permesso non vengono modificati qui.',
    ],
    [
      { keptAny: 'yes', removedAny: 'no' },
      'Kept, because other subjects are in them: team-b-readers. Rights Ada holds through a group or another grant are not changed here.',
      'Mantenuti, perché ci sono altri soggetti: team-b-readers. I diritti che Ada ha tramite un gruppo o un altro permesso non vengono modificati qui.',
    ],
    [
      { keptAny: 'yes', removedAny: 'yes' },
      'Access grants deleted with Ada: ada-admin. Kept, because other subjects are in them: team-b-readers. Rights Ada holds through a group or another grant are not changed here.',
      'Permessi di accesso eliminati insieme a Ada: ada-admin. Mantenuti, perché ci sono altri soggetti: team-b-readers. I diritti che Ada ha tramite un gruppo o un altro permesso non vengono modificati qui.',
    ],
    [
      { keptAny: 'no', removedAny: 'no' },
      'No access grants are deleted with Ada. Rights Ada holds through a group or another grant are not changed here.',
      'Insieme a Ada non viene eliminato nessun permesso di accesso. I diritti che Ada ha tramite un gruppo o un altro permesso non vengono modificati qui.',
    ],
  ])('flags %#', async (flags, en, it) => {
    expect(await say('en', { ...base, ...flags })).toBe(en)
    expect(await say('it', { ...base, ...flags })).toBe(it)
  })
})
