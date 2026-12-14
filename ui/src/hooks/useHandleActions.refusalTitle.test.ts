// @vitest-environment jsdom
/** The refused write's toast keeps the HTTP code and its words (never "Failure - undefined") behind Details; its title and sentence are plain. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement, Fragment, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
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

const postRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }
const refuse = async (status: number, text: string) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status, text: () => Promise.resolve(text) } as unknown as Response)))
  const ctx = makeCtx()
  await dispatchAction(restAction(), { resourcesRefs: { items: [postRef] } }, ctx)
  expect(ctx.notification.error).toHaveBeenCalledTimes(1)

  return (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: ReactNode; message: string }
}

/** What the toast says behind its Details disclosure: the status line and the server's message. */
const detailsOf = (toast: { description: ReactNode }): string => {
  render(createElement(Fragment, null, toast.description))
  fireEvent.click(screen.getByRole('button', { name: /Details/ }))

  return screen.getByTestId('plain-refusal').textContent ?? ''
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the refusal toast details', () => {
  it('a Kyverno denial (400, no reason): "400 - Bad Request", description unchanged', async () => {
    const message = 'admission webhook "nvpol.validate.kyverno.svc-fail" denied the request: Policy identity-lifecycle-access-request-decided-by failed: only a member of the decider groups or a listed decider changes spec.decision, never a ServiceAccount'
    const toast = await refuse(400, JSON.stringify({ apiVersion: 'v1', code: 400, kind: 'Status', message, metadata: {}, status: 'Failure' }))
    const details = detailsOf(toast)
    expect(details).toContain('400 - Bad Request')
    expect(details).toContain(message)
  })

  it('an RBAC denial (403 with reason): the reason is the words', async () => {
    const toast = await refuse(403, JSON.stringify({ code: 403, kind: 'Status', message: 'forbidden', reason: 'Forbidden', status: 'Failure' }))
    expect(detailsOf(toast)).toContain('403 - Forbidden')
  })

  it('a snowplow-originated Status (504 Timeout from the page budget): its reason', async () => {
    const toast = await refuse(504, JSON.stringify({ code: 504, kind: 'Status', message: 'budget', reason: 'Timeout', status: 'Failure' }))
    expect(detailsOf(toast)).toContain('504 - Timeout')
  })

  it('an unmapped code with no reason never says undefined or Failure', async () => {
    const toast = await refuse(418, JSON.stringify({ code: 418, kind: 'Status', message: 'teapot', status: 'Failure' }))
    expect(detailsOf(toast)).toContain('418 - Request Refused')
  })

  it('a non-JSON body (a gateway HTML page): the unhandled-error toast, no undefined/Failure title', async () => {
    const toast = await refuse(502, '<html>Bad Gateway</html>')
    expect(toast.message).not.toMatch(/undefined|Failure/)
  })
})
