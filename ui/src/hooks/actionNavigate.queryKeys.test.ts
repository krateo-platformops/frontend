/**
 * `navigate.queryKeys`: query parameters whose values are catalog messages, resolved in the viewer's language
 * and URL-encoded when the person clicks. A key the catalog lacks adds nothing; the path's own parameter wins.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../i18n'
import type { WidgetAction } from '../types/Widget'

import { runNavigate } from './actionNavigate'
import { withQueryKeys } from './actionQueryKeys'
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
