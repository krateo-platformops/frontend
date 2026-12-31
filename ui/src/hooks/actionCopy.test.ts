// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/** The copy action: the exact text on the clipboard, a toast that says so, and nothing sent. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { WidgetAction } from '../types/Widget'

import { writeClipboard } from './actionCopy'
import { type ActionContext, dispatchAction } from './useHandleActions'

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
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

const copy = (text: string, over: Record<string, unknown> = {}): WidgetAction => ({ id: 'copy', text, type: 'copy', ...over })
const stubClipboard = (writeText: (text: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}
const sent = (ctx: ActionContext, level: 'error' | 'success') => (ctx.notification[level] as ReturnType<typeof vi.fn>).mock.calls.map((call) => call[0] as { description: string; message: string })

afterEach(() => {
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
  Reflect.deleteProperty(document, 'execCommand')
})

describe('writeClipboard', () => {
  it('uses the clipboard API where there is one', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    await expect(writeClipboard('apiVersion: v1')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('apiVersion: v1')
  })

  it('falls back to selecting a field when the API is absent (a portal on plain http)', async () => {
    const exec = vi.fn(() => true)
    document.execCommand = exec
    let copied = ''
    exec.mockImplementation(() => {
      copied = document.querySelector('textarea')?.value ?? ''

      return true
    })
    await expect(writeClipboard('kubectl get pods')).resolves.toBe(true)
    expect(exec).toHaveBeenCalledWith('copy')
    expect(copied).toBe('kubectl get pods')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('falls back when the API refuses, and says false when nothing worked', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')))
    document.execCommand = vi.fn(() => false)
    await expect(writeClipboard('x')).resolves.toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
})

describe('the copy action', () => {
  it('copies the exact text and says so, sending nothing to the server', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(copy('kind: Pod\nmetadata:\n  name: x\n'), { resourcesRefs: { items: [] } }, ctx)
    expect(writeText).toHaveBeenCalledWith('kind: Pod\nmetadata:\n  name: x\n')
    expect(sent(ctx, 'success')).toEqual([{ description: 'Copied to the clipboard.', message: 'Copied' }])
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('the action\'s own successMessage is the toast text', async () => {
    stubClipboard(() => Promise.resolve())
    const ctx = makeCtx()
    await dispatchAction(copy('x', { successMessage: 'Manifest copied' }), { resourcesRefs: { items: [] } }, ctx)
    expect(sent(ctx, 'success')[0].description).toBe('Manifest copied')
  })

  it('on a row action, fills ${field} placeholders from the row, so one action serves every row', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    const ctx = makeCtx()
    await dispatchAction(copy('kubectl get pod ${name} -n ${meta.ns}'), { customPayload: { meta: { ns: 'prod' }, name: 'api' }, resourcesRefs: { items: [] } }, ctx)
    expect(writeText).toHaveBeenCalledWith('kubectl get pod api -n prod')
  })

  it('copies nothing, and says so, when a placeholder has no plain value (missing, or a list)', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    const ctx = makeCtx()
    await dispatchAction(copy('get ${name}'), { customPayload: { other: 1 }, resourcesRefs: { items: [] } }, ctx)
    await dispatchAction(copy('get ${names}'), { customPayload: { names: ['a', 'b'] }, resourcesRefs: { items: [] } }, ctx)
    expect(writeText).not.toHaveBeenCalled()
    expect(sent(ctx, 'error')).toHaveLength(2)
    expect(sent(ctx, 'error')[0].description).toBe('There is nothing to copy here yet.')
  })

  it('an empty text copies nothing', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    const ctx = makeCtx()
    await dispatchAction(copy(''), { resourcesRefs: { items: [] } }, ctx)
    expect(writeText).not.toHaveBeenCalled()
    expect(sent(ctx, 'error')).toHaveLength(1)
  })

  it('says so when the browser will not copy', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')))
    document.execCommand = vi.fn(() => false)
    const ctx = makeCtx()
    await dispatchAction(copy('x'), { resourcesRefs: { items: [] } }, ctx)
    expect(sent(ctx, 'success')).toHaveLength(0)
    expect(sent(ctx, 'error')[0].message).toBe('Not copied')
  })
})

describe('{portalAddress}', () => {
  it('is the address the portal is open at, so what is copied opens from anywhere', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    const ctx = makeCtx()
    await dispatchAction(copy('{portalAddress}/public/request-access'), { resourcesRefs: { items: [] } }, ctx)
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/public/request-access`)
    expect(sent(ctx, 'success')).toHaveLength(1)
  })
})
