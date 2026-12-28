// @vitest-environment jsdom
/**
 * A failed turn makes the rail read the tenant's credit again, through the real provider and the real hook. The rail
 * never reads the error's words: whatever a failed turn says, only the credit RESTAction's answer changes what it shows.
 */
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigContextModule from '../../context/ConfigContext'
import type { WidgetTransport } from '../../transport/widgetTransport'

import type * as ActionBridgeModule from './actionBridge'
import type * as ProviderModule from './AgentikoProvider'
import type * as PreviewSurfaceModule from './previewSurface'
import type * as PublishTargetFormModule from './publishTargetForm'
import type { AgentikoFrame, AgentikoSendRequest } from './types'

const harness = vi.hoisted(() => ({
  sends: [] as { request: AgentikoSendRequest; onFrame: (frame: AgentikoFrame) => void }[],
}))

vi.mock('../../context/ConfigContext', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigContextModule>()),
  useConfigContext: () => ({ config: { api: {
    AGENTIKO_API_BASE_URL: 'https://gateway.example/api/a2a/krateo-system/agentiko',
    SNOWPLOW_API_BASE_URL: 'https://snowplow.test',
    TENANT_CREDIT: '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=tenant-trial&namespace=krateo-system',
  } } }),
}))
vi.mock('./askDeepLink', () => ({ useAskDeepLink: () => undefined }))
vi.mock('./useApprovalLink', () => ({ useApprovalLink: () => undefined }))
vi.mock('./useAgentikoContext', () => ({
  buildContextDelta: () => ({}),
  useAgentikoContext: () => ({ collect: () => ({ focus: 'Home', route: '/', widgets: [] }) }),
}))
vi.mock('./actionBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof ActionBridgeModule>()),
  useAgentikoActionBridge: () => ({ apply: vi.fn() }),
}))
vi.mock('./previewSurface', async (importOriginal) => ({
  ...(await importOriginal<typeof PreviewSurfaceModule>()),
  AgentikoPreviewDrawer: () => null,
}))
vi.mock('./publishTargetForm', async (importOriginal) => ({
  ...(await importOriginal<typeof PublishTargetFormModule>()),
  PublishTargetFormHost: () => null,
}))
vi.mock('./transport', () => {
  const stub = {
    respondToApproval: () => () => undefined,
    send: (request: AgentikoSendRequest, handlers: { onFrame: (frame: AgentikoFrame) => void }) => {
      harness.sends.push({ onFrame: handlers.onFrame, request })
      return () => undefined
    },
  }
  return { a2aAuthHeader: () => ({}), createEchoTransport: () => stub, createKagentTransport: () => stub }
})

const CREDIT_PATH = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=tenant-trial&namespace=krateo-system'

type Api = ReturnType<typeof ProviderModule.useAgentiko>

const answer = (credit?: Record<string, unknown>) => () => Promise.resolve(new Response(JSON.stringify({ status: credit ? { credit } : { trial: null } })))
const TRIAL = { reason: 'trial_exhausted', state: 'suspended' }

const mount = async (reads: (() => Promise<Response>)[]) => {
  const creditFetch = vi.fn((_url: string) => (reads.shift() ?? answer())())
  const transport = { fetch: creditFetch, identity: 'signed-in', live: true, onUnauthorized: () => undefined, writes: true } as unknown as WidgetTransport
  vi.resetModules()
  const { AgentikoProvider, useAgentiko } = await import('./AgentikoProvider')
  const { useAgentikoCreditState } = await import('./licence')
  // After the reset, like the provider: one module registry, so the hook and the provider share one transport context.
  const { WidgetTransportProvider } = await import('../../transport/widgetTransport')
  let api: Api | undefined
  let credit: ReturnType<typeof useAgentikoCreditState>
  // What the rail does: it takes the credit the provider read once for the whole app (the read registers itself for a failed turn).
  const Probe = () => {
    api = useAgentiko()
    credit = useAgentikoCreditState()
    return null
  }
  render(<WidgetTransportProvider value={transport}><AgentikoProvider><Probe /></AgentikoProvider></WidgetTransportProvider>)
  return { api: () => ({ ...(api as Api), credit: credit?.credit, creditPhase: credit?.phase }), creditFetch }
}

beforeEach(() => {
  harness.sends.length = 0
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the rail reads the credit through the provider', () => {
  it('reads once at mount, for every agent entry point, and again when the rail opens, from the configured endpoint', async () => {
    const { api, creditFetch } = await mount([answer(TRIAL), answer(TRIAL)])
    await waitFor(() => expect(api().creditPhase).toBe('trial'))
    expect(creditFetch).toHaveBeenCalledTimes(1)
    act(() => { api().setOpen(true) })
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(2))
    expect(creditFetch.mock.calls[0][0]).toContain(CREDIT_PATH)
    expect(creditFetch.mock.calls[0][0]).toBe('https://snowplow.test/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=tenant-trial&namespace=krateo-system')
  })

  it('a failed turn reads the credit again and the notice follows the answer', async () => {
    const { api, creditFetch } = await mount([answer(), answer(TRIAL)])
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(1))
    expect(api().creditPhase).toBe('none')
    act(() => { api().send('why is orders-db not ready?') })
    act(() => { harness.sends[0].onFrame({ kind: 'error', message: 'the turn failed', status: 500 }) })
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(api().creditPhase).toBe('trial'))
  })

  it('never reads the error text: an error that talks about credit changes nothing when the source says active', async () => {
    const { api, creditFetch } = await mount([answer(), answer()])
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(1))
    act(() => { api().send('q') })
    act(() => { harness.sends[0].onFrame({ kind: 'error', message: 'error 402: insufficient credit, trial_exhausted, monthly_limit', status: 402 }) })
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(2))
    expect(api().creditPhase).toBe('none')
    expect(api().credit).toEqual({ kind: 'active' })
    // The refusal itself stays in the transcript as the turn's own words; the rail neither hides nor contradicts it.
    expect(api().messages.at(-1)?.failure?.message).toContain('error 402: insufficient credit')
  })

  it('an error that says nothing about credit still shows it when the source says suspended', async () => {
    const { api, creditFetch } = await mount([answer(), answer(TRIAL)])
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(1))
    act(() => { api().send('q') })
    act(() => { harness.sends[0].onFrame({ kind: 'error', message: 'something went wrong', status: 500 }) })
    await waitFor(() => expect(api().creditPhase).toBe('trial'))
  })
})
