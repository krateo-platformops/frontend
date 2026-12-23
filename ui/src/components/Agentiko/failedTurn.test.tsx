// @vitest-environment jsdom
/**
 * A turn that ends in an error, through the real provider: what had arrived stays, the sentence is the message's `failure`
 * (not text appended to the answer), and the `done` the transport sends after an error does not wipe the answer.
 */
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigContextModule from '../../context/ConfigContext'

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
  useConfigContext: () => ({ config: { api: { AGENTIKO_API_BASE_URL: 'https://gateway.example/api/a2a/krateo-system/agentiko', SNOWPLOW_API_BASE_URL: 'https://snowplow.test' } } }),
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

type Api = ReturnType<typeof ProviderModule.useAgentiko>

const mount = async () => {
  vi.resetModules()
  const { AgentikoProvider, useAgentiko } = await import('./AgentikoProvider')
  const { WidgetTransportProvider } = await import('../../transport/widgetTransport')
  let api: Api | undefined
  const Probe = () => {
    api = useAgentiko()
    return null
  }
  const transport = { fetch: vi.fn(() => Promise.resolve(new Response('{}'))), identity: 'signed-in', live: true, onUnauthorized: () => undefined, writes: true } as never
  render(<WidgetTransportProvider value={transport}><AgentikoProvider><Probe /></AgentikoProvider></WidgetTransportProvider>)
  return () => api as Api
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

const lastTurn = (api: () => Api) => api().messages.at(-1)

describe('a turn that ends in an error', () => {
  it('keeps what had arrived, puts the sentence in `failure`, and the done after the error does not wipe either', async () => {
    const api = await mount()
    act(() => { api().send('why is orders-db not ready?') })
    act(() => { harness.sends[0].onFrame({ delta: 'I started checking the Pods and', kind: 'text' }) })
    act(() => { harness.sends[0].onFrame({ kind: 'error', message: 'Agentiko did not answer (503). Try again in a moment.', status: 503 }) })
    expect(lastTurn(api)?.text).toBe('I started checking the Pods and')
    expect(lastTurn(api)?.failure).toEqual({ brokeOff: false, message: 'Agentiko did not answer (503). Try again in a moment.', status: 503 })
    expect(lastTurn(api)?.streaming).toBe(false)
    expect(api().streaming).toBe(false)
    // the transport sends `done` after an error (first-attempt error, lost stream): it must change nothing
    act(() => { harness.sends[0].onFrame({ kind: 'done' }) })
    await waitFor(() => expect(api().streaming).toBe(false))
    expect(lastTurn(api)?.text).toBe('I started checking the Pods and')
    expect(lastTurn(api)?.failure?.message).toBe('Agentiko did not answer (503). Try again in a moment.')
  })

  it('an error with nothing arrived leaves the sentence and an empty answer, not a wiped bubble', async () => {
    const api = await mount()
    act(() => { api().send('q') })
    act(() => { harness.sends[0].onFrame({ kind: 'error', message: 'Agentiko could not be reached.' }) })
    act(() => { harness.sends[0].onFrame({ kind: 'done' }) })
    expect(lastTurn(api)?.text).toBe('')
    expect(lastTurn(api)?.failure?.message).toBe('Agentiko could not be reached.')
  })

  it('a break-off says so, and asking again is an ordinary turn with the same question', async () => {
    const api = await mount()
    act(() => { api().send('why is orders-db not ready?') })
    act(() => { harness.sends[0].onFrame({ delta: 'Some of it', kind: 'text' }) })
    act(() => { harness.sends[0].onFrame({ brokeOff: true, kind: 'error', message: 'It stopped.' }) })
    expect(lastTurn(api)?.failure).toEqual({ brokeOff: true, message: 'It stopped.' })
    act(() => { api().send('why is orders-db not ready?') })
    expect(harness.sends).toHaveLength(2)
    expect(harness.sends[1].request.text).toBe('why is orders-db not ready?')
  })

  it('CONTROL: an answer that ends well has no failure', async () => {
    const api = await mount()
    act(() => { api().send('q') })
    act(() => { harness.sends[0].onFrame({ delta: 'The answer.', kind: 'text' }) })
    act(() => { harness.sends[0].onFrame({ kind: 'done' }) })
    await waitFor(() => expect(lastTurn(api)?.streaming).toBe(false))
    expect(lastTurn(api)?.failure).toBeUndefined()
    expect(lastTurn(api)?.text).toBe('The answer.')
  })
})
