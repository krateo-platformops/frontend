// @vitest-environment jsdom
/** The refresh action: the widgets read again (one, or every one of the page), nothing sent, nothing written. */
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'
import { mayRunOnMount } from '../widgets/Button/mountAction'

import { refreshMatcher } from './actionRefresh'
import { type ActionContext, dispatchAction } from './useHandleActions'

const makeCtx = (invalidate: ActionContext['invalidateQueries'] = vi.fn(() => Promise.resolve())): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: invalidate,
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn(() => Promise.resolve(undefined)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const EVENTS_PATH = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=events&namespace=demo'
const refs: ResourcesRefs = { items: [{ allowed: true, id: 'events', path: EVENTS_PATH, payload: {}, verb: 'GET' }] }
const refresh = (over: Record<string, unknown> = {}): WidgetAction => ({ id: 'retry', type: 'refresh', ...over })

afterEach(() => { vi.unstubAllGlobals() })

describe('refresh', () => {
  it('without a ref reads every widget of the page again, and sends nothing itself', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const ctx = makeCtx()
    await dispatchAction(refresh(), { resourcesRefs: { items: [] } }, ctx)
    expect(ctx.invalidateQueries).toHaveBeenCalledTimes(1)
    expect(ctx.invalidateQueries).toHaveBeenCalledWith()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.navigate).not.toHaveBeenCalled()
  })

  it('with a ref reads again only the widget that ref names', async () => {
    const ctx = makeCtx()
    await dispatchAction(refresh({ resourceRefId: 'events' }), { resourcesRefs: refs }, ctx)
    expect(ctx.invalidateQueries).toHaveBeenCalledWith([EVENTS_PATH])
  })

  it('a ref the button does not carry is reported, and nothing is read', async () => {
    const ctx = makeCtx()
    await dispatchAction(refresh({ resourceRefId: 'nope' }), { resourcesRefs: refs }, ctx)
    expect(ctx.invalidateQueries).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('with `loading`, the indicator stays on until the reads have ended', async () => {
    let finish: () => void = () => undefined
    const ctx = makeCtx(vi.fn(() => new Promise<void>((resolve) => { finish = resolve })))
    const done = dispatchAction(refresh({ loading: { display: true } }), { resourcesRefs: { items: [] } }, ctx)
    await Promise.resolve()
    expect(ctx.setLoading).toHaveBeenCalledWith(true)
    expect(ctx.setLoading).not.toHaveBeenCalledWith(false)
    finish()
    await done
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('never runs on mount: a press is what asks for it', () => {
    expect(mayRunOnMount({ resourceRefId: 'events', type: 'refresh' }, refs)).toBe(false)
  })
})

describe('refreshMatcher', () => {
  it('reaches every read of the named widget (each extras and each page), and no other widget nor any other query', async () => {
    const client = new QueryClient()
    const canonical = '/call?apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=events&namespace=demo&resource=tables'
    const keys = [
      ['widgets', canonical, '{}'],
      ['widgets', canonical, '{"q":"x"}', 2],
      ['widgets', '/call?apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=other&namespace=demo&resource=tables', '{}'],
      ['events', canonical],
    ]
    keys.forEach((key) => { client.setQueryData(key, 1) })
    await client.invalidateQueries({ predicate: refreshMatcher([EVENTS_PATH]) })
    expect(keys.map((key) => client.getQueryState(key)?.isInvalidated)).toEqual([true, true, false, false])
  })
})
