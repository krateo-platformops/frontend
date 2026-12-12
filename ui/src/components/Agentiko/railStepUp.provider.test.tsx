// @vitest-environment jsdom
/**
 * The rail's step-up, through the REAL provider and rail. A tool-result frame whose text carries the gated-tool
 * marker opens the portal's verification dialog; on success the rail offers "Retry the step that needed
 * verification", and clicking it puts that prompt in the composer WITHOUT sending a turn. Behaviour, not wiring:
 * before this, a marker in a tool result did nothing at all.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const harness = vi.hoisted(() => ({
  sends: [] as { request: AgentikoSendRequest; onFrame: (frame: AgentikoFrame) => void }[],
  verify: vi.fn(),
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AGENTIKO_API_BASE_URL: 'https://gateway.example/api/a2a/krateo-system/agentiko', AUTHN_API_BASE_URL: 'http://authn.test' } } }),
}))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: vi.fn() } }) }))
vi.mock('../../stepup/verifyConfirm', () => ({ runVerifyingConfirm: harness.verify }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./askDeepLink', () => ({ useAskDeepLink: () => undefined }))
vi.mock('./useApprovalLink', () => ({ useApprovalLink: () => undefined }))
vi.mock('./useAgentikoContext', () => ({
  buildContextDelta: () => ({}),
  useAgentikoContext: () => ({ collect: () => ({ focus: 'Home', route: '/', widgets: [] }), readRenderedWidgets: () => [] }),
}))
vi.mock('./actionBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof ActionBridgeModule>()),
  useAgentikoActionBridge: () => ({ apply: vi.fn() }),
}))
vi.mock('./previewSurface', async (importOriginal) => ({ ...(await importOriginal<typeof PreviewSurfaceModule>()), AgentikoPreviewDrawer: () => null }))
vi.mock('./publishTargetForm', async (importOriginal) => ({ ...(await importOriginal<typeof PublishTargetFormModule>()), PublishTargetFormHost: () => null }))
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

import { holdCredential, stepUpClaimsOf } from '../../stepup/stepUpCredential'
import { signIn, stepUpToken } from '../../stepup/testSupport'

import type * as ActionBridgeModule from './actionBridge'
import { AgentikoProvider, useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import { agentikoComposerDraftStore } from './composerDraftStore'
import { agentikoConversationStore } from './conversationStore'
import type * as PreviewSurfaceModule from './previewSurface'
import type * as PublishTargetFormModule from './publishTargetForm'
import type { AgentikoFrame, AgentikoSendRequest } from './types'

const MARKER = 'tool failed: denied request: krateo:step-up-required acr=gold capability=composition.delete; Deleting a composition'
const RETRY = 'Retry the step that needed verification'

type Api = ReturnType<typeof useAgentiko>

const mount = () => {
  let api: Api | undefined
  const Probe = () => {
    api = useAgentiko()
    return null
  }
  render(<AgentikoProvider><Probe /><AgentikoRail /></AgentikoProvider>)
  return { api: () => api as Api }
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  Element.prototype.scrollIntoView = noop
})

beforeEach(() => {
  harness.sends.length = 0
  harness.verify.mockReset()
  localStorage.clear()
  signIn('admin@example.com')
  agentikoConversationStore.setMessages(() => [])
  agentikoComposerDraftStore.setTypedDraft('')
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const startTurnAndRefuse = (api: () => Api) => {
  act(() => { api().setOpen(true) })
  act(() => { api().send('delete the composition') })
  expect(harness.sends).toHaveLength(1)
  act(() => {
    harness.sends[0].onFrame({ id: 't1', kind: 'tool_result', name: 'k8s_delete', output: MARKER })
  })
}

describe('rail step-up through the provider', () => {
  it('a tool result carrying the marker opens the verification dialog for its acr and label', async () => {
    harness.verify.mockResolvedValue(false)
    const { api } = mount()
    startTurnAndRefuse(api)

    await waitFor(() => { expect(harness.verify).toHaveBeenCalledTimes(1) })
    expect(harness.verify.mock.calls[0][0]).toMatchObject({ request: { acr: 'gold', label: 'Deleting a composition' } })
    // Cancelled: the transcript is just the person's turn and the (empty) answer, with no chip.
    expect(screen.queryByRole('button', { name: RETRY })).toBeNull()
  })

  it('a tool result without the marker opens nothing', async () => {
    const { api } = mount()
    act(() => { api().setOpen(true) })
    act(() => { api().send('how many pods?') })
    act(() => { harness.sends[0].onFrame({ id: 't1', kind: 'tool_result', name: 'k8s_get', output: 'three pods' }) })
    await act(async () => { await Promise.resolve() })
    expect(harness.verify).not.toHaveBeenCalled()
  })

  it('on success the chip puts the retry prompt in the composer and sends nothing', async () => {
    harness.verify.mockImplementation(() => {
      const token = stepUpToken('admin@example.com', 15 * 60_000)
      const claims = stepUpClaimsOf(token)
      if (claims) { holdCredential({ acr: 'gold', expiresAt: claims.expiresAt, token, username: 'admin@example.com' }) }
      return Promise.resolve(true)
    })
    const { api } = mount()
    startTurnAndRefuse(api)

    const chip = await screen.findByRole('button', { name: RETRY })
    const sendsBefore = harness.sends.length
    fireEvent.click(chip)

    expect(agentikoComposerDraftStore.getSnapshot().text).toBe(RETRY)
    expect(harness.sends).toHaveLength(sendsBefore)
    expect(api().messages.filter((message) => message.role === 'user').map((message) => message.text)).toEqual(['delete the composition'])
  })
})
