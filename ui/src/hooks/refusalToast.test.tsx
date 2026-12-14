// @vitest-environment jsdom
/** A refused write's toast in plain words: one sentence, the technical facts behind "Details". */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { refusalSentence, refusalToast } from './refusalToast'
import { type ActionContext, dispatchAction } from './useHandleActions'

afterEach(cleanup)

const refusal = { description: 'forbidden: User cannot patch deployments in namespace "x"', message: '403 - Forbidden' }
const body = { message: refusal.description, reason: 'Forbidden' }
const identity = (text: string) => text

describe('refusalToast', () => {
  it('not plain: the toast is exactly what it was', () => {
    expect(refusalToast(undefined, 403, body, identity, undefined, refusal)).toBe(refusal)
    expect(refusalToast(false, 403, body, identity, undefined, refusal)).toBe(refusal)
  })

  it('plain: a 401 or 403 is "no permission", anything else "did not go through"', () => {
    expect(refusalSentence(403)).toBe('You do not have permission to do this. Ask an admin for access.')
    expect(refusalSentence(401)).toBe(refusalSentence(403))
    expect(refusalSentence(500)).toBe('That did not go through. Try again, and ask an admin if it keeps happening.')
  })

  it('plain: the sentence is the main text and the status and server message sit behind Details', () => {
    const toast = refusalToast(true, 403, body, identity, undefined, refusal)
    expect(toast.message).toBe('Not done')
    render(<>{toast.description}</>)
    const shown = screen.getByTestId('plain-refusal')
    expect(shown.querySelector('p')!.textContent).toBe('You do not have permission to do this. Ask an admin for access.')
    expect(shown.querySelector('p')!.textContent).not.toContain('forbidden:')
    expect(shown.textContent).toContain('Details')
    expect(shown.textContent).not.toContain('403 - Forbidden')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(shown.textContent).toContain('403 - Forbidden')
    expect(shown.textContent).toContain('User cannot patch deployments')
  })

  it('plain: the action\'s own errorMessage is the sentence', () => {
    const toast = refusalToast(true, 403, body, identity, 'Only owners can scale this.', { ...refusal, description: 'Only owners can scale this.' })
    render(<>{toast.description}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe('Only owners can scale this.')
  })

  it('plain: the server text is scrubbed like everywhere else', () => {
    const toast = refusalToast(true, 400, { message: 'token abc123 rejected' }, (text) => text.replace('abc123', '***'), undefined, refusal)
    render(<>{toast.description}</>)
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal').textContent).toContain('token *** rejected')
    expect(screen.getByTestId('plain-refusal').textContent).not.toContain('abc123')
  })
})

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

describe('plainRefusal on an action', () => {
  const run = async (plainRefusal: boolean | undefined) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve(JSON.stringify({ code: 403, kind: 'Status', message: 'forbidden: secret rbac text', reason: 'Forbidden', status: 'Failure' })) } as unknown as Response)))
    const ctx = makeCtx()
    await dispatchAction(restAction({ plainRefusal }), { resourcesRefs: { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }] } }, ctx)

    return (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: unknown; message: string }
  }
  afterEach(() => { vi.unstubAllGlobals() })

  it('set: the toast is the plain one', async () => {
    const toast = await run(true)
    expect(toast.message).toBe('Not done')
    expect(typeof toast.description).not.toBe('string')
  })

  it('unset: the toast is the platform\'s own, as before', async () => {
    const toast = await run(undefined)
    expect(toast.message).toBe('403 - Forbidden')
    expect(toast.description).toBe('forbidden: secret rbac text')
  })
})
