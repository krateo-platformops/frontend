/**
 * A Button's loading state (the spinner replacing its icon) belongs to a request that is RUNNING. While the confirmation
 * dialog is open nothing runs, so the button reads idle; it starts loading when the person confirms, and goes back to
 * idle on Cancel. An action with no confirmation raises it at the click, as ever.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../types/Widget'

import { restAction } from './__fixtures__/restAction'
import { dispatchAction, type ActionContext } from './useHandleActions'

const refs = (items: ResourcesRefs['items']): ResourcesRefs => ({ items })
const postRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }

interface Probe { ctx: ActionContext; loading: () => boolean; log: string[]; settle: (answer: boolean) => void }

/** A context whose confirm waits for `settle`, and which logs the loading state at each step. */
const probe = (): Probe => {
  let loading = false
  const log: string[] = []
  let settle: (answer: boolean) => void = () => undefined
  const ctx = {
    apiBaseUrl: 'http://sp',
    closeDrawer: vi.fn(),
    confirm: vi.fn(() => new Promise<boolean>((resolve) => {
      log.push(`confirm opened, loading=${loading}`)
      settle = resolve
    })),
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
    resolveJq: vi.fn(() => Promise.resolve('')),
    setLoading: vi.fn((value: boolean) => { loading = value; log.push(`loading=${value}`) }),
    subscribeSse: (() => () => undefined) as never,
    supportsCallProvenance: () => Promise.resolve(false),
  } as unknown as ActionContext
  return { ctx, loading: () => loading, log, settle: (answer) => { settle(answer) } }
}

const flush = () => new Promise<void>((resolve) => { setTimeout(resolve, 0) })
const fetched = () => vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('{}') } as unknown as Response))
const loadingAction = restAction({ loading: { display: true } })

afterEach(() => { vi.unstubAllGlobals() })

describe('a Button with a loading state and a confirmation step', () => {
  it('reads idle while the confirmation dialog is open', async () => {
    vi.stubGlobal('fetch', fetched())
    const probed = probe()
    const run = dispatchAction(loadingAction, { resourcesRefs: refs([postRef]) }, probed.ctx)
    await flush()
    expect(probed.ctx.confirm).toHaveBeenCalledTimes(1)
    expect(probed.loading()).toBe(false)
    probed.settle(false)
    await run
  })

  it('starts loading when the person confirms, and the write goes out then', async () => {
    const fetchMock = fetched()
    vi.stubGlobal('fetch', fetchMock)
    const probed = probe()
    const run = dispatchAction(loadingAction, { resourcesRefs: refs([postRef]) }, probed.ctx)
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
    probed.settle(true)
    await run
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // idle while the dialog was open, loading after the confirm, idle again once the write is done (the settle is reported twice, as ever)
    const steps = probed.log.filter((line) => line.startsWith('loading=') || line.startsWith('confirm')).filter((line, index, all) => line !== all[index - 1])
    expect(steps).toEqual(['loading=true', 'loading=false', 'confirm opened, loading=false', 'loading=true', 'loading=false'])
  })

  it('goes back to idle on Cancel, and sends nothing', async () => {
    const fetchMock = fetched()
    vi.stubGlobal('fetch', fetchMock)
    const probed = probe()
    const run = dispatchAction(loadingAction, { resourcesRefs: refs([postRef]) }, probed.ctx)
    await flush()
    probed.settle(false)
    await run
    expect(probed.loading()).toBe(false)
    expect(probed.log.includes('loading=true')).toBe(true)
    expect(probed.log[probed.log.length - 1]).toBe('loading=false')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('an action with no confirmation step', () => {
  it('raises the loading state at the click, as before', async () => {
    const probed = probe()
    await dispatchAction(
      { id: 'd', loading: { display: true }, resourceRefId: 'ref', type: 'openDrawer' } as never,
      { resourcesRefs: refs([{ allowed: true, id: 'ref', path: '/api/drawer', payload: {}, verb: 'GET' }]) },
      probed.ctx,
    )
    const states = probed.log.filter((line) => line.startsWith('loading='))
    expect(states[0]).toBe('loading=true')
    expect(states[states.length - 1]).toBe('loading=false')
    expect(probed.ctx.confirm).not.toHaveBeenCalled()
  })

  it('never shows loading for an action that did not ask for it, confirmation or not', async () => {
    vi.stubGlobal('fetch', fetched())
    const probed = probe()
    const run = dispatchAction(restAction(), { resourcesRefs: refs([postRef]) }, probed.ctx)
    await flush()
    probed.settle(true)
    await run
    expect(probed.log.includes('loading=true')).toBe(false)
  })
})
