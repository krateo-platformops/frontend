import { IntlMessageFormat } from 'intl-messageformat'
import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/** What a grant gives is told by what was read: its rules, or the role it points to by name, or that nobody could say. Nothing is called unreadable when no read failed. */
const catalogs = { en: en as Record<string, string>, it: it_ as Record<string, string> }
const say = (lang: 'en' | 'it', key: string, values: Record<string, number | string>) => new IntlMessageFormat(catalogs[lang][`app.settings.${key}`], lang).format(values)
const row = { gives: 'rights', name: 'devs', namespace: 'team-a', rights: 'get on widgets', role: 'removed', roleKind: 'Role', roleName: 'edit', subjectKind: 'User' }

describe('the question before a grant is revoked', () => {
  it.each([
    ['en', {}, 'This removes the grant that lets the user devs do this in team-a: get on widgets. They keep'],
    ['en', { gives: 'role', role: 'foreign', roleKind: 'ClusterRole' }, 'This removes the grant of the user devs in team-a. It gives the cluster role edit. They keep'],
    ['en', { gives: 'role', role: 'foreign' }, 'This removes the grant of the user devs in team-a. It gives the role edit in team-a. They keep'],
    ['en', { gives: 'unchecked', subjectKind: 'Group' }, 'This removes the grant of the group devs in team-a. It gives the role edit in team-a. Whether that role exists and what it allows wasn’t checked. It counts'],
    ['en', { gives: 'none' }, 'This removes the grant of the user devs in team-a. Its role is missing or has no rules, so this grant allows nothing. They keep'],
    ['it', {}, 'Questa azione rimuove la concessione che permette all’utente devs di fare questo in team-a: get on widgets. Restano'],
    ['it', { gives: 'role', role: 'foreign', roleKind: 'ClusterRole' }, 'Questa azione rimuove la concessione dell’utente devs in team-a. Assegna il ruolo del cluster edit. Restano'],
    ['it', { gives: 'role', role: 'foreign' }, 'Questa azione rimuove la concessione dell’utente devs in team-a. Assegna il ruolo edit in team-a. Restano'],
    ['it', { gives: 'unchecked', subjectKind: 'Group' }, 'Questa azione rimuove la concessione del gruppo devs in team-a. Assegna il ruolo edit in team-a. Non è stato verificato se quel ruolo esiste e che cosa consente. Vale'],
    ['it', { gives: 'none' }, 'Questa azione rimuove la concessione dell’utente devs in team-a. Il suo ruolo manca o non ha regole, quindi questa concessione non consente nulla. Restano'],
  ] as const)('%s, %j', (lang, change, begins) => {
    expect(say(lang, 'access-revoke.confirm-message-role', { ...row, ...change })).toMatch(new RegExp(`^${begins.replace(/\./g, '\\.')}`))
  })

  it.each([
    ['en', 'foreign', 'The role itself stays, because the portal didn’t create it.'],
    ['en', 'kept', 'The role itself stays, because another role binding uses it or that couldn’t be checked.'],
    ['en', 'unchecked', 'The role itself stays, because it couldn’t be checked whether the portal created it.'],
    ['it', 'unchecked', 'Il ruolo resta, perché non è stato possibile verificare se è stato creato dal portale.'],
    ['it', 'foreign', 'Il ruolo resta, perché non è stato creato dal portale.'],
    ['it', 'kept', 'Il ruolo resta, perché lo usa un altro role binding o non è stato possibile verificarlo.'],
  ] as const)('%s, the role is %s', (lang, role, sentence) => {
    expect(say(lang, 'access-revoke.confirm-message-role', { ...row, role })).toContain(sentence)
    expect(say(lang, 'access-revoke.confirm-message-role', row)).not.toContain(sentence)
  })
})

describe('what a grant gives, in the table', () => {
  it.each([
    ['en', 'ClusterRole', 'yes', 'Cluster role edit'],
    ['en', 'Role', 'no', 'Role edit in team-a · not checked'],
    ['it', 'ClusterRole', 'no', 'Ruolo del cluster edit · non verificato'],
    ['it', 'Role', 'yes', 'Ruolo edit in team-a'],
  ] as const)('%s, %s, checked %s', (lang, roleKind, checked, text) => {
    expect(say(lang, 'access-grants.gives-role', { checked, namespace: 'team-a', roleKind, roleName: 'edit' })).toBe(text)
  })
})

describe('grants that name other people too', () => {
  it.each([
    ['en', 1, 'It also names other people, so it wasn’t deleted. Take sam out of it.'],
    ['en', 2, 'They also name other people, so they weren’t deleted. Take sam out of each.'],
    ['it', 1, 'Vale anche per altre persone, quindi non è stata eliminata. Togli sam da questa concessione.'],
    ['it', 2, 'Valgono anche per altre persone, quindi non sono state eliminate. Togli sam da ciascuna.'],
  ] as const)('%s, %i', (lang, count, text) => {
    expect(say(lang, 'people.shared-text-count', { count, username: 'sam' })).toBe(text)
  })
})
