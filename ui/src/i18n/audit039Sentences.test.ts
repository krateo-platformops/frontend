import { beforeAll, describe, expect, it } from 'vitest'

import en from './en.json'
import { loadCatalog } from './i18n'
import it_ from './it.json'
import { resolveMessage } from './resolve'

beforeAll(async () => { await loadCatalog('it') })

const say = (key: string, locale: 'en' | 'it', params: Record<string, string | number> = {}) => resolveMessage(`app.audit.${key}`, { locale, params })
const catalogs = [en, it_] as Record<string, string>[]

describe('the audit page’s words for the records of audit v0.38.0 and v0.39.0', () => {
  it('names the administrator first and the account second when a session was in an administrator’s hands', () => {
    const params = { admin: 'bob', name: 'alice' }
    expect(say('user.in-session', 'en', params)).toBe('bob, in the session of alice')
    expect(say('user.in-session', 'it', params)).toBe('bob, nella sessione di alice')
    expect(say('user.in-session-unknown', 'en', { name: 'alice' })).toBe('An administrator, in the session of alice')
    expect(say('user.in-session-unknown', 'it', { name: 'alice' })).toBe('Un amministratore, nella sessione di alice')
    expect(say('cards.title-idp-impersonated', 'en', { target: 'alice' })).toBe('Session of alice opened by an administrator')
    expect(say('cards.title-idp-impersonated', 'it', { target: 'alice' })).toBe('Sessione di alice aperta da un amministratore')
  })

  // audit.UsernameMoveReasons(), audit.UsernameRetireReasons() and audit.DecisionReasons() of v0.39.0.
  it('has a sentence of its own for every new reason', () => {
    const reasons = ['move-not-allowed', 'move-own-account', 'move-user-blocked', 'move-from-mismatch', 'move-to-has-name', 'move-to-not-configured', 'move-lookup-incomplete', 'move-not-a-person', 'move-not-held',
      'retire-not-allowed', 'retire-not-a-person', 'retire-not-blocked', 'retire-not-ended', 'retire-claimant-mismatch', 'retire-identity-unknown'].map((reason) => `app.audit.drawer.reason-denial-${reason}`)
    const decisions = ['incomplete', 'not-eligible', 'duplicate', 'not-recognised', 'other', 'not-given'].map((reason) => `app.audit.drawer.decision-reason-${reason}`)
    for (const catalog of catalogs) {
      const texts = [...reasons, ...decisions].map((key) => catalog[key])
      expect(texts.filter((text) => !text)).toEqual([])
      expect(new Set(texts).size).toBe(21)
    }
  })

  // The groups were read after the event: the words must not say that the action added anybody.
  it('says that the groups of a new account were read later', () => {
    expect(say('drawer.field-groups-at-reading-count', 'en', { count: 3 })).toBe('Groups when the event was read: 3')
    expect(say('drawer.groups-at-reading-note', 'it')).toContain('Non dicono')
  })

  // A sign-in of the platform known by the session's hash to be one an administrator opened: what follows in that session can't be told apart.
  it('says of a sign-in an administrator opened that later actions are recorded under the person’s name', () => {
    expect(say('drawer.session-opened-by-admin', 'en')).toBe('Opened by an administrator. Later actions of this session are recorded under this person’s name.')
    expect(say('drawer.session-opened-by-admin', 'it')).toBe('Aperta da un amministratore. Le azioni successive di questa sessione sono registrate a nome di questa persona.')
  })

  // The denial reasons of older releases of the audit library that had none, so the page showed the code.
  it('has a sentence of its own for the older reasons too', () => {
    const reasons = ['account-disabled', 'ambiguous-account', 'bad-credentials', 'code-rejected', 'endpoint-not-allowed', 'id-token-rejected', 'name-in-use', 'policy-refused', 'reserved-group',
      'session-end-not-allowed', 'sign-in-method-not-allowed', 'unknown-account', 'username-lookup-not-allowed', 'username-reserve-not-allowed'].map((reason) => `app.audit.drawer.reason-denial-${reason}`)
    for (const catalog of catalogs) {
      const texts = reasons.map((key) => catalog[key])
      expect(texts.filter((text) => !text)).toEqual([])
      expect(new Set(texts).size).toBe(14)
    }
    // The record says that the details were refused, not which of them.
    expect(say('drawer.reason-denial-bad-credentials', 'en')).toBe('The sign-in details weren’t accepted.')
    expect(say('drawer.reason-denial-bad-credentials', 'it')).toBe('I dati di accesso non sono stati accettati.')
  })

  // A record can say that an administrator was there without saying who: the page says both, and names nobody.
  it('says that the record doesn’t name the administrator', () => {
    expect(say('drawer.session-in-hands-unknown', 'en')).toBe('An administrator was using this account’s session. The record doesn’t say who. This is not the account owner’s own action.')
    expect(say('drawer.session-in-hands-unknown', 'it')).toBe('Un amministratore stava usando la sessione di questo account. Il record non dice chi. Non è un’azione del titolare dell’account.')
  })

  // The record an installation writes to test its own pipeline is left out on purpose, and the page says why.
  it('says why the test records are left out', () => {
    expect(say('left-out.reason-audit-test', 'en')).toBe('Test records: the installation writes them to check that recording works. Nothing was done.')
    expect(say('left-out.reason-audit-test', 'it')).toBe('Record di prova: l’installazione li scrive per verificare che la registrazione funzioni. Non è stato fatto nulla.')
  })
})
