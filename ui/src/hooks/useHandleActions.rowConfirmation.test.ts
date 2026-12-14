// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/** A row action's confirmation names the clicked row, and its typed-name gate is never dropped. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const makeCtx = (confirm: ActionContext['confirm']): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  closeModal: vi.fn(),
  confirm,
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

const refs: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'DELETE' as const }] }
const rowAction: WidgetAction = {
  confirmation: { message: 'Removes ${name}.', okLabel: 'Delete', title: 'Delete ${name}?', typeToConfirm: { value: '${name}' } },
  headers: [],
  id: 'delete',
  resourceRefId: 'ref',
  type: 'rest',
}

afterEach(() => { vi.unstubAllGlobals() })

describe('row action confirmation', () => {
  it('hands the gate the clicked row\'s words and name to type', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response)))
    const confirm = vi.fn(() => Promise.resolve(false))
    await dispatchAction(rowAction, { customPayload: { name: 'payments-api' }, resourcesRefs: refs }, makeCtx(confirm))
    expect(confirm).toHaveBeenCalledOnce()
    const given = (confirm.mock.calls[0] as unknown[])[1] as { title: string; message: string; typeToConfirm: { value: string } }
    expect(given.title).toBe('Delete payments-api?')
    expect(given.message).toBe('Removes payments-api.')
    expect(given.typeToConfirm.value).toBe('payments-api')
  })

  it('does not run, and says so, when the name to type cannot be filled', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx(confirm)
    await dispatchAction(rowAction, { customPayload: { other: 'x' }, resourcesRefs: refs }, ctx)
    expect(confirm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
  })
})
