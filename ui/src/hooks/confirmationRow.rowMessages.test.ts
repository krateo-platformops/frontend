// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../i18n'
import type { ResourceRef, ResourcesRefs, RestActionConfirmation, WidgetAction } from '../types/Widget'

import { fillConfirmationRow } from './confirmationRow'
import { type ActionContext, dispatchAction } from './useHandleActions'

/**
 * A confirmation written once for every row holds messages whose parameters are the row's values (`${field}`). Those messages are not resolved
 * when the page is drawn, because a `select` or a `plural` on a value that is not there yet would take its `other` branch, and the click comes
 * too late to choose another. They are resolved at the click, after the row's values are in, in the language of that moment.
 */
const ref = (name: string) => ['$', '{', name, '}'].join('')
const BUNDLE = 'translation'
const PLACE = 'test.rowmsg.place'
const COUNT = 'test.rowmsg.count'
const NAMED = 'test.rowmsg.named'
const SUMMARY = 'app.settings.users.delete-confirm-grants-summary'

beforeEach(async () => {
  await setLocale('en')
  i18n.addResources('en', BUNDLE, {
    [COUNT]: '{count, plural, one {# grant is removed} other {# grants are removed}}',
    [NAMED]: 'Remove {subject}?',
    [PLACE]: '{where, select, cluster {on the whole platform} other {in the namespace {namespace}}}',
  })
  i18n.addResources('it', BUNDLE, {
    [COUNT]: '{count, plural, one {# permesso viene rimosso} other {# permessi vengono rimossi}}',
    [NAMED]: 'Rimuovere {subject}?',
    [PLACE]: '{where, select, cluster {su tutta la piattaforma} other {nel namespace {namespace}}}',
  })
})
afterEach(async () => {
  await setLocale('en')
  vi.unstubAllGlobals()
})

const placeConfirmation = (): RestActionConfirmation => ({
  message: 'literal place',
  messageKey: PLACE,
  messageParams: { namespace: ref('ns'), where: ref('where') },
  okLabel: 'ok',
  title: 'literal title',
})

/** What the page holds after it is drawn, and what the click makes of it. */
const drawn = (confirmation: RestActionConfirmation): RestActionConfirmation => resolveMessageKeys({ confirmation }).confirmation

describe('when the page is drawn', () => {
  it('holds back a message whose parameters name a row value: key, parameters and literal stay', () => {
    const held = drawn(placeConfirmation()) as unknown as Record<string, unknown>
    expect(held.messageKey).toBe(PLACE)
    expect(held.messageParams).toEqual({ namespace: ref('ns'), where: ref('where') })
    expect(held.message).toBe('literal place')
  })

  it('resolves a message with no row value in its parameters, as it always did', () => {
    const plain = drawn({ message: 'literal', messageKey: PLACE, messageParams: { namespace: 'shop', where: 'cluster' }, okLabel: 'ok', title: 't' })
    expect(plain.message).toBe('on the whole platform')
    expect((plain as unknown as Record<string, unknown>).messageKey).toBeUndefined()
  })

  it('resolves a placeholder outside a confirmation as it always did (nothing fills it there)', () => {
    const outside = resolveMessageKeys({ title: 'literal', titleKey: NAMED, titleParams: { subject: ref('subject') } }) as unknown as Record<string, unknown>
    expect(outside.titleKey).toBeUndefined()
    expect(outside.title).toBe(`Remove ${ref('subject')}?`)
  })
})

describe('at the click: select', () => {
  it.each([
    ['en', 'cluster', 'on the whole platform'],
    ['en', 'namespace', 'in the namespace shop'],
    ['it', 'cluster', 'su tutta la piattaforma'],
    ['it', 'namespace', 'nel namespace shop'],
  ] as const)('%s, where = %s: %s', async (lang, where, text) => {
    await setLocale(lang)
    expect(fillConfirmationRow(drawn(placeConfirmation()), { ns: 'shop', where })?.message).toBe(text)
  })

  it('a value missing from the row never takes the `other` branch: the literal is what is shown', () => {
    const filled = fillConfirmationRow(drawn(placeConfirmation()), { ns: 'shop' })
    expect(filled?.message).toBe('literal place')
    expect(filled?.message).not.toContain('namespace')
  })

  it('switching the language between drawing and clicking says it in the language of the click', async () => {
    const held = drawn(placeConfirmation())
    await setLocale('it')
    expect(fillConfirmationRow(held, { ns: 'shop', where: 'cluster' })?.message).toBe('su tutta la piattaforma')
    await setLocale('en')
    expect(fillConfirmationRow(held, { ns: 'shop', where: 'cluster' })?.message).toBe('on the whole platform')
  })
})

describe('at the click: plural, a number from the row arrives as a number', () => {
  const counting = (): RestActionConfirmation => ({ message: 'literal', messageKey: COUNT, messageParams: { count: ref('count') }, okLabel: 'ok', title: 't' })

  it.each([
    ['en', 1, '1 grant is removed'],
    ['en', 3, '3 grants are removed'],
    ['it', 1, '1 permesso viene rimosso'],
    ['it', 3, '3 permessi vengono rimossi'],
    ['en', 0, '0 grants are removed'],
  ] as const)('%s, count %s: %s', async (lang, count, text) => {
    await setLocale(lang)
    expect(fillConfirmationRow(drawn(counting()), { count })?.message).toBe(text)
  })

  it('a count that is missing from the row shows the literal', () => {
    expect(fillConfirmationRow(drawn(counting()), {})?.message).toBe('literal')
  })
})

describe('a plain {subject} is as it was', () => {
  it('says the row\'s name, in both languages', async () => {
    const named = (): RestActionConfirmation => ({ message: 'm', okLabel: 'ok', title: 'literal', titleKey: NAMED, titleParams: { subject: ref('subject') } })
    expect(fillConfirmationRow(drawn(named()), { subject: 'Ada' })?.title).toBe('Remove Ada?')
    await setLocale('it')
    expect(fillConfirmationRow(drawn(named()), { subject: 'Ada' })?.title).toBe('Rimuovere Ada?')
  })
})

describe('the Delete user grants sentence, over the row path', () => {
  const sentence = (): RestActionConfirmation => ({
    message: 'literal',
    messageKey: SUMMARY,
    messageParams: { kept: ref('kept'), keptAny: ref('keptAny'), nothingAny: ref('nothingAny'), removed: ref('removed'), removedAny: ref('removedAny'), user: ref('user') },
    okLabel: 'ok',
    title: 't',
  })

  it.each([
    ['en', { keptAny: 'no', nothingAny: 'no', removedAny: 'yes' }, 'Access grants deleted with Ada: a. Rights Ada holds'],
    ['en', { keptAny: 'yes', nothingAny: 'no', removedAny: 'no' }, 'Kept, because other subjects are in them: b. Rights Ada holds'],
    ['en', { keptAny: 'yes', nothingAny: 'no', removedAny: 'yes' }, 'Access grants deleted with Ada: a. Kept, because other subjects are in them: b. Rights Ada holds'],
    ['en', { keptAny: 'no', nothingAny: 'yes', removedAny: 'no' }, 'No access grants are deleted with Ada. Rights Ada holds'],
    ['en', { keptAny: 'no', nothingAny: 'no', removedAny: 'no' }, 'Rights Ada holds'],
    ['it', { keptAny: 'no', nothingAny: 'no', removedAny: 'yes' }, 'Permessi di accesso eliminati insieme a Ada: a. I diritti che Ada ha'],
    ['it', { keptAny: 'yes', nothingAny: 'no', removedAny: 'no' }, 'Mantenuti, perché ci sono altri soggetti: b. I diritti che Ada ha'],
    ['it', { keptAny: 'no', nothingAny: 'yes', removedAny: 'no' }, 'Insieme a Ada non viene eliminato nessun permesso di accesso. I diritti che Ada ha'],
    ['it', { keptAny: 'no', nothingAny: 'no', removedAny: 'no' }, 'I diritti che Ada ha'],
  ] as const)('%s %j', async (lang, flags, start) => {
    await setLocale(lang)
    expect(fillConfirmationRow(drawn(sentence()), { kept: 'b', removed: 'a', user: 'Ada', ...flags })?.message?.startsWith(start)).toBe(true)
  })

  it('a flag missing from the row shows the literal, never a sentence chosen on nothing', () => {
    expect(fillConfirmationRow(drawn(sentence()), { kept: 'b', keptAny: 'no', removed: 'a', removedAny: 'no', user: 'Ada' })?.message).toBe('literal')
  })
})

describe('through the dispatcher: the dialog a click opens', () => {
  const makeCtx = (seen: RestActionConfirmation[]): ActionContext => ({
    apiBaseUrl: 'http://sp',
    closeDrawer: vi.fn(),
    confirm: vi.fn((_radius: unknown, confirmation?: RestActionConfirmation) => {
      if (confirmation) { seen.push(confirmation) }

      return Promise.resolve(false)
    }),
    eventsBaseUrl: 'http://ev',
    getAccessToken: vi.fn(() => 'tok'),
    invalidateQueries: vi.fn(() => Promise.resolve()),
    message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
    navigate: vi.fn(),
    notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
    openDrawer: vi.fn(),
    openModal: vi.fn(),
    provenanceEnabled: false,
    registerCleanup: vi.fn(),
    reloadRoutes: vi.fn(),
    resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
    setLoading: vi.fn(),
    subscribeSse: vi.fn(() => () => undefined),
    supportsCallProvenance: () => Promise.resolve(false),
  })
  const refTo: ResourceRef = { allowed: true, id: 'revoke-ref', path: '/call?resource=placeholder', payload: { spec: { paused: true } }, verb: 'PATCH' }
  const refs: ResourcesRefs = { items: [refTo] }
  const action = (): WidgetAction => ({
    confirmation: {
      message: 'literal',
      messageKey: PLACE,
      messageParams: { namespace: ref('ns'), where: ref('where') },
      okLabel: 'Revoke',
      title: 'Revoke access?',
      titleKey: NAMED,
      titleParams: { subject: ref('subject') },
    },
    headers: [],
    id: 'revoke',
    resourceRefId: 'revoke-ref',
    target: { apiVersion: ref('apiVersion'), name: ref('name'), namespace: ref('ns'), resource: ref('resource') },
    type: 'rest',
  } as unknown as WidgetAction)
  const row = { apiVersion: 'v1', name: 'binding', ns: 'shop', resource: 'rolebindings', subject: 'Ada', where: 'cluster' }

  it('the page is drawn in English and the click happens in Italian: the dialog names the row and says where, in Italian', async () => {
    const page = resolveMessageKeys({ actions: { rest: [action()] } })
    await setLocale('it')
    const seen: RestActionConfirmation[] = []
    vi.stubGlobal('fetch', vi.fn())
    await dispatchAction(page.actions.rest[0], { customPayload: row, resourcesRefs: refs }, makeCtx(seen))

    expect(seen).toHaveLength(1)
    expect(seen[0].title).toBe('Rimuovere Ada?')
    expect(seen[0].message).toBe('su tutta la piattaforma')
  })

  it('a second row, from the same definition, gets its own words', async () => {
    const page = resolveMessageKeys({ actions: { rest: [action()] } })
    const seen: RestActionConfirmation[] = []
    vi.stubGlobal('fetch', vi.fn())
    await dispatchAction(page.actions.rest[0], { customPayload: { ...row, subject: 'Grace', where: 'namespace' }, resourcesRefs: refs }, makeCtx(seen))
    await dispatchAction(page.actions.rest[0], { customPayload: { ...row, subject: 'Alan', where: 'cluster' }, resourcesRefs: refs }, makeCtx(seen))

    expect(seen.map((confirmation) => [confirmation.title, confirmation.message])).toEqual([
      ['Remove Grace?', 'in the namespace shop'],
      ['Remove Alan?', 'on the whole platform'],
    ])
  })
})

describe('the Remove registry window message, over the row path', () => {
  const REMOVE = 'app.settings.registries.remove-confirm-lines-ok'
  const removal = (): RestActionConfirmation => ({
    message: 'literal',
    messageKey: REMOVE,
    messageParams: { blueprints: ref('blueprints'), credentials: ref('credentials') },
    okLabel: 'Remove',
    title: 'Remove?',
  })

  it.each([
    ['en', 1, 'none', 'Installed from this registry: 1 blueprint.', 'This registry has no credentials.'],
    ['en', 2, 'none', 'Installed from this registry: 2 blueprints.', 'This registry has no credentials.'],
    ['en', 2, 'reg-secret', 'Installed from this registry: 2 blueprints.', 'The Secret reg-secret stays where it is.'],
    ['it', 1, 'none', 'Installati da questo registry: 1 blueprint.', 'Questo registry non ha credenziali.'],
    ['it', 2, 'reg-secret', 'Installati da questo registry: 2 blueprint.', 'Il Secret reg-secret resta dov’è.'],
  ] as const)('%s, %s blueprints, credentials %s', async (lang, blueprints, credentials, count, secret) => {
    await setLocale(lang)
    const held = drawn(removal())
    for (const value of [blueprints, String(blueprints)]) {
      const message = fillConfirmationRow(held, { blueprints: value, credentials })?.message
      expect(message).toContain(count)
      expect(message).toContain(secret)
      expect(message).not.toContain('The Secret none')
    }
  })
})
