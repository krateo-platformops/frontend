// @vitest-environment jsdom
/**
 * `navigate.queryKeys`: query parameters whose values are catalog messages, resolved in the viewer's language
 * and URL-encoded when the person clicks. A key the catalog lacks adds nothing; the path's own parameter wins.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../i18n'
import { RESERVED_PARAM_NAMES } from '../i18n/reservedParams'
import type { WidgetAction } from '../types/Widget'

import { runNavigate } from './actionNavigate'
import { cutEncoded, MAX_ENCODED_VALUE, openPageAddress, PAGE_ADDRESS_PARAM, withQueryKeys } from './actionQueryKeys'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const SUBJECT = 'test.navigate.subject'
const ctxOf = () => {
  const ctx = {
    confirm: vi.fn(() => Promise.resolve(true)),
    message: { destroy: vi.fn() },
    navigate: vi.fn(),
    notification: { error: vi.fn() },
    resolveJq: vi.fn(),
    setLoading: vi.fn(),
  }
  return { ctx, typed: ctx as unknown as ActionContext }
}
const action = (extra: Record<string, unknown>) => ({ id: 'go', path: '/service-desk/new', type: 'navigate', ...extra }) as unknown as WidgetAction & { type: 'navigate' }
const runtime = {} as unknown as ActionRuntime

beforeEach(async () => {
  i18n.addResources('en', 'translation', { [SUBJECT]: 'Access to another namespace & more' })
  i18n.addResources('it', 'translation', { [SUBJECT]: 'Accesso a un altro namespace' })
  await setLocale('en')
})
afterEach(async () => { await setLocale('en') })

describe('withQueryKeys', () => {
  it('adds the catalog text, URL-encoded, in the language in force', async () => {
    expect(withQueryKeys('/service-desk/new', { subject: SUBJECT })).toBe('/service-desk/new?subject=Access%20to%20another%20namespace%20%26%20more')
    await setLocale('it')
    expect(withQueryKeys('/service-desk/new', { subject: SUBJECT })).toBe('/service-desk/new?subject=Accesso%20a%20un%20altro%20namespace')
  })

  it('a key the catalog does not have adds nothing, and its name never reaches the address', () => {
    expect(withQueryKeys('/x', { subject: 'test.navigate.no-such-key' })).toBe('/x')
    expect(withQueryKeys('/x?a=1', { subject: 'test.navigate.no-such-key' })).toBe('/x?a=1')
    // CONTROL: the same call with a key the catalog has does add it, so the empty answers above are the rule, not a broken helper.
    expect(withQueryKeys('/x', { subject: SUBJECT })).toContain('subject=')
  })

  it('a parameter the path already carries keeps the path\'s value', () => {
    expect(withQueryKeys('/x?subject=mine', { subject: SUBJECT })).toBe('/x?subject=mine')
    expect(withQueryKeys('/x?a=1&subject=mine', { other: SUBJECT, subject: SUBJECT })).toBe('/x?a=1&subject=mine&other=Access%20to%20another%20namespace%20%26%20more')
  })

  it('keeps the query already there and the fragment last', () => {
    expect(withQueryKeys('/x?a=1#top', { subject: SUBJECT })).toBe('/x?a=1&subject=Access%20to%20another%20namespace%20%26%20more#top')
  })

  it('no queryKeys changes nothing', () => {
    expect(withQueryKeys('/x?a=1', undefined)).toBe('/x?a=1')
    expect(withQueryKeys('/x', {})).toBe('/x')
  })
})

describe('runNavigate with queryKeys', () => {
  it('goes to the address with the words in the viewer\'s language', async () => {
    const { ctx, typed } = ctxOf()
    await setLocale('it')
    await runNavigate(action({ queryKeys: { subject: SUBJECT } }), runtime, typed)
    expect(ctx.navigate).toHaveBeenCalledExactlyOnceWith('/service-desk/new?subject=Accesso%20a%20un%20altro%20namespace')
  })

  it('an action without queryKeys goes where it always went', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action({}), runtime, typed)
    expect(ctx.navigate).toHaveBeenCalledExactlyOnceWith('/service-desk/new')
  })
})

const BODY = 'test.navigate.body'
const PLAIN = 'test.navigate.plain'

describe('queryMessageValues', () => {
  beforeEach(() => {
    i18n.addResources('en', 'translation', {
      [BODY]: 'Composition: {name}\nState: {state, select, failed {Not ready} healthy {Ready} other {{state}}}\n{hasReason, select, yes {Reason: {reason}\n} other {}}Page: {pageAddress}',
      [PLAIN]: 'Needs {name}',
    })
    i18n.addResources('it', 'translation', {
      [BODY]: 'Composizione: {name}\nStato: {state, select, failed {Non pronta} healthy {Pronta} other {{state}}}\n{hasReason, select, yes {Motivo: {reason}\n} other {}}Pagina: {pageAddress}',
    })
  })
  const page = 'https://portal.example.com/compositions/team-a/orders'
  const decoded = (address: string, name: string) => new URLSearchParams(address.split('?')[1]).get(name)

  it('fills the message with the values by parameter name, and the page address is the browser\'s', () => {
    const out = withQueryKeys('/service-desk/new', { body: BODY }, { body: { hasReason: 'yes', name: 'orders', reason: 'Unavailable', state: 'failed' } }, page)
    expect(decoded(out, 'body')).toBe(`Composition: orders\nState: Not ready\nReason: Unavailable\nPage: ${page}`)
  })

  it('one message, one line left out when its value says no (no empty line), and the state is said in the viewer\'s language', async () => {
    const without = withQueryKeys('/x', { body: BODY }, { body: { hasReason: 'no', name: 'orders', state: 'healthy' } }, page)
    expect(decoded(without, 'body')).toBe(`Composition: orders\nState: Ready\nPage: ${page}`)
    await setLocale('it')
    expect(decoded(withQueryKeys('/x', { body: BODY }, { body: { hasReason: 'no', name: 'orders', state: 'failed' } }, page), 'body')).toBe(`Composizione: orders\nStato: Non pronta\nPagina: ${page}`)
    // CONTROL: a state the select does not know is shown as sent, so the two answers above are the message's, not a stub.
    expect(decoded(withQueryKeys('/x', { body: BODY }, { body: { hasReason: 'no', name: 'orders', state: 'pending' } }, page), 'body')).toContain('Stato: pending')
  })

  it('escapes what an address cannot hold: & # = ? + quotes, a percent sign and line breaks', () => {
    const out = withQueryKeys('/x', { subject: PLAIN }, { subject: { name: 'a&b#c=d?e+f "g" 100% é\nnext' } }, page)
    expect(out).not.toMatch(/[ "\n#]/)
    expect(out.split('?')[1].split('&')).toHaveLength(1)
    expect(decoded(out, 'subject')).toBe('Needs a&b#c=d?e+f "g" 100% é\nnext')
  })

  it('a message that needs a value it was not given adds nothing, and the key never reaches the address', () => {
    const out = withQueryKeys('/x?a=1', { subject: PLAIN }, { subject: {} }, page)
    expect(out).toBe('/x?a=1')
    expect(out).not.toContain(PLAIN)
    expect(withQueryKeys('/x', { subject: PLAIN }, undefined, page)).toBe('/x')
    // CONTROL: with its value the same message is added.
    expect(withQueryKeys('/x', { subject: PLAIN }, { subject: { name: 'orders' } }, page)).toBe('/x?subject=Needs%20orders')
  })

  it('a chart cannot set the page address', () => {
    const out = withQueryKeys('/x', { body: BODY }, { body: { hasReason: 'no', name: 'o', pageAddress: 'https://evil.example', state: 'failed' } }, page)
    expect(decoded(out, 'body')).toContain(`Page: ${page}`)
    expect(out).not.toContain('evil')
  })

  it('only scalar values are taken', () => {
    const odd = { body: { hasReason: 'no', name: 'orders', nested: { a: 1 }, state: 'failed' } } as unknown as Record<string, Record<string, string>>
    expect(decoded(withQueryKeys('/x', { body: BODY }, odd, page), 'body')).toContain('Composition: orders')
  })

  it('the encoded value is cut with an ellipsis within the limit, at a whole character', () => {
    const out = withQueryKeys('/x', { subject: PLAIN }, { subject: { name: 'é'.repeat(5000) } }, page)
    const [, value] = out.split('subject=')
    expect(value.length).toBeLessThanOrEqual(MAX_ENCODED_VALUE)
    expect(decodeURIComponent(value).endsWith('…')).toBe(true)
    expect(decodeURIComponent(value)).not.toContain('\uFFFD')
    // CONTROL: a short value is not cut.
    expect(decoded(withQueryKeys('/x', { subject: PLAIN }, { subject: { name: 'orders' } }, page), 'subject')).toBe('Needs orders')
    expect(cutEncoded('short')).toBe('short')
    expect(encodeURIComponent(cutEncoded('😀'.repeat(900))).length).toBeLessThanOrEqual(MAX_ENCODED_VALUE)
  })

  it('pageAddress is not a name i18next reads as its own option', () => {
    expect(RESERVED_PARAM_NAMES.has(PAGE_ADDRESS_PARAM)).toBe(false)
  })

  it('the page address of the open page is its origin and path: no query and no fragment', () => {
    expect(openPageAddress({ origin: 'https://portal.example.com', pathname: '/incidents/ns/name' })).toBe('https://portal.example.com/incidents/ns/name')
  })

  it('runNavigate hands the values on and adds the address of the page it was clicked on', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action({ queryKeys: { subject: PLAIN }, queryMessageValues: { subject: { name: 'orders' } } }), {} as unknown as ActionRuntime, typed)
    expect(ctx.navigate).toHaveBeenCalledExactlyOnceWith('/service-desk/new?subject=Needs%20orders')
  })
})
