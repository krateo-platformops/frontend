// @vitest-environment jsdom
/**
 * A task the agent ENDS as failed (kagent reports a refused model call as a normal status update: state `failed`, `final`, the raw error as
 * its text), through the REAL transport, the real provider and the real credit hook: the rail gets an error, not an answer; the credit is read
 * again by itself and its notice follows in the same turn; and what the person can read is our sentence, never the raw text with the model's address.
 *
 * The payload is built from kagent's executor source and the gateway's 402 body; nobody captured a real one.
 */
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigContextModule from '../../context/ConfigContext'
import type { WidgetTransport } from '../../transport/widgetTransport'

import type * as ActionBridgeModule from './actionBridge'
import type * as ProviderModule from './AgentikoProvider'
import type * as PreviewSurfaceModule from './previewSurface'
import type * as PublishTargetFormModule from './publishTargetForm'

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
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})


const ADDRESS = 'https://llm.example/v1/chat/completions'
const RAW = `LLM error: STREAM_ERROR POST "${ADDRESS}": 402 Payment Required {"type":"insufficient_credits","code":"trial_exhausted"}`
const sse = (events: unknown[]) => events.map((result) => `data: ${JSON.stringify({ id: 1, jsonrpc: '2.0', result })}\n\n`).join('')
const FAILED_TURN = sse([
  { contextId: 'c', final: false, kind: 'status-update', status: { message: { metadata: { kagent_adk_partial: true }, parts: [{ kind: 'text', text: 'Here is what I found so far.' }], role: 'agent' }, state: 'working' }, taskId: 't' },
  { contextId: 'c', final: true, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: RAW }], role: 'agent' }, state: 'failed' }, taskId: 't' },
])

describe('a task that ends as failed', () => {
  it('is an error for the rail, with our sentence; the credit is read again by itself and its notice follows; the address is nowhere', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(FAILED_TURN, { headers: { 'content-type': 'text/event-stream' }, status: 200 }))))
    const { api, creditFetch } = await mount([answer(), answer(TRIAL)])
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(1))
    expect(api().creditPhase).toBe('none')
    act(() => { api().send('why is orders-db not ready?') })
    await waitFor(() => expect(api().messages.at(-1)?.failure).toBeDefined())
    const turn = api().messages.at(-1)
    expect(turn?.failure?.message).toBe('Agentiko could not finish this answer. Try again in a moment; if it keeps happening, ask your platform administrator.')
    expect(turn?.text).toBe('Here is what I found so far.')
    expect(JSON.stringify(api().messages)).not.toContain('llm.example')
    expect(JSON.stringify(api().messages)).not.toContain('STREAM_ERROR')
    await waitFor(() => expect(creditFetch).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(api().creditPhase).toBe('trial'))
    expect(api().streaming).toBe(false)
  })
})
