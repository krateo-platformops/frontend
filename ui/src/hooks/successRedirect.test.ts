// @vitest-environment jsdom
/**
 * A write's success redirect must not undo a navigation the person made while the write was finishing.
 *
 * THE BUG (acmp acceptance, /blueprints/onboard): Validate → Confirm update succeeds and the page shows "Validated". The write's
 * `onSuccessNavigateTo` (`?step=validate`) runs only after the cache refetch the dispatcher awaits, and that refetch took seconds.
 * The person clicked "Continue to Sandbox test" in the meantime (`?step=sandbox`), and 25 ms later the late redirect sent them back
 * to `?step=validate`. A fresh page with the same query did not do it, because there was no write in flight.
 *
 * Run against a REAL browser router: the subject is the address the person ends up on. The dispatcher's own `navigate` is the
 * router's, and the cache refetch is a promise the test settles when it chooses, as a slow refetch does.
 */
import { createBrowserRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { type ActionContext, dispatchAction } from './useHandleActions'

const VALIDATE = '/blueprints/onboard?name=shop&step=validate'
const SANDBOX = '/blueprints/onboard?name=shop&step=sandbox'

let router: ReturnType<typeof createBrowserRouter>
let settleRefetch: () => void = () => undefined

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  // The refetch after the write: slow, settled by the test.
  invalidateQueries: vi.fn(() => new Promise<void>((resolve) => { settleRefetch = resolve })),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: (path: string) => router.navigate(path),
  notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expr: string) => Promise.resolve(expr)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const patchRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'PATCH' as const }
const address = () => `${window.location.pathname}${window.location.search}`
const tick = () => new Promise<void>((resolve) => { setTimeout(resolve, 20) })

beforeEach(() => {
  window.history.replaceState(null, '', VALIDATE)
  router = createBrowserRouter([{ element: null, path: '*' }])
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response)))
})
afterEach(() => {
  vi.unstubAllGlobals()
  router.dispose()
})

describe('a write whose success redirect arrives after the person moved on', () => {
  it('does not take them back: the redirect is skipped when the address changed since the action started', async () => {
    const ctx = makeCtx()
    const done = dispatchAction(restAction({ onSuccessNavigateTo: VALIDATE, successMessage: 'Validated' }), { resourcesRefs: { items: [patchRef] } }, ctx)
    await tick()
    // The write has succeeded and the page says so; the refetch is still running. The person clicks Continue.
    expect(ctx.notification.success).toHaveBeenCalled()
    await router.navigate(SANDBOX)
    expect(address()).toBe(SANDBOX)
    settleRefetch()
    await tick()
    settleRefetch()
    await done
    await tick()
    expect(address()).toBe(SANDBOX)
  })

  it('still redirects when the person stayed where the action started', async () => {
    const ctx = makeCtx()
    const done = dispatchAction(restAction({ onSuccessNavigateTo: '/blueprints/onboard?name=shop&step=sandbox', successMessage: 'Validated' }), { resourcesRefs: { items: [patchRef] } }, ctx)
    await tick()
    settleRefetch()
    await tick()
    settleRefetch()
    await done
    await tick()
    expect(address()).toBe(SANDBOX)
  })
})
