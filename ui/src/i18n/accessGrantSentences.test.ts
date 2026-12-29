import { IntlMessageFormat } from 'intl-messageformat'
import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/** The confirmation of "Grant access" is a whole sentence for a group, a person and a kind it does not know. */
const catalogs = { en: en as Record<string, string>, it: it_ as Record<string, string> }
const say = (lang: 'en' | 'it', subjectKind: string) => new IntlMessageFormat(catalogs[lang]['app.settings.access-grant.confirm-message-named'], lang)
  .format({ name: 'devs', namespace: 'team-a', preset: 'Viewer', subjectKind })

describe('the confirmation of Grant access', () => {
  it.each([
    ['en', 'Group', 'The group devs gets the Viewer preset in team-a. It creates a role and a role binding.'],
    ['en', 'User', 'devs gets the Viewer preset in team-a. It creates a role and a role binding.'],
    ['en', 'Robot', 'devs gets the Viewer preset in team-a. It creates a role and a role binding.'],
    ['it', 'Group', 'Il gruppo devs riceve il preset Viewer in team-a. Crea un ruolo e un role binding.'],
    ['it', 'User', 'devs riceve il preset Viewer in team-a. Crea un ruolo e un role binding.'],
    ['it', 'Robot', 'devs riceve il preset Viewer in team-a. Crea un ruolo e un role binding.'],
  ] as const)('%s, %s', (lang, kind, sentence) => {
    expect(say(lang, kind)).toBe(sentence)
  })
})
