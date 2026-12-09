// @vitest-environment jsdom
/**
 * The licence has one rule (licence.ts `licensedByConfig`): an agent endpoint is configured and
 * AGENTIKO_AVAILABLE is not "false". The provider and the tab's icon (favicon.ts) must never
 * disagree about it, so the real provider's `licensed` is compared with `licensedByConfig` on the
 * same config. The one deliberate addition is the dev-only echo switch (VITE_AUTOPILOT_ECHO), which
 * only the provider reads.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigContextModule from '../../context/ConfigContext'

import type * as ActionBridgeModule from './actionBridge'
import { AgentikoProvider, useAgentiko } from './AgentikoProvider'
import { agentikoConversationStore } from './conversationStore'
import { licensedByConfig } from './licence'
import type * as PreviewSurfaceModule from './previewSurface'
import type * as PublishTargetFormModule from './publishTargetForm'

const harness = vi.hoisted(() => ({ api: {} }))

vi.mock('../../context/ConfigContext', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigContextModule>()),
  useConfigContext: () => ({ config: { api: harness.api } }),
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
  const stub = { respondToApproval: () => () => undefined, send: () => () => undefined }
  return { a2aAuthHeader: () => ({}), createEchoTransport: () => stub, createKagentTransport: () => stub }
})

let api: ReturnType<typeof useAgentiko>
const Probe = () => {
  api = useAgentiko()
  return null
}

/** What the provider says about this config. */
const providerLicensed = (config: Record<string, string>): boolean => {
  harness.api = config
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
  render(<AgentikoProvider><Probe /></AgentikoProvider>)
  const { licensed } = api
  cleanup()
  return licensed
}

beforeEach(() => {
  localStorage.clear()
  agentikoConversationStore.reset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the provider and the favicon share one licence rule', () => {
  const cases: Array<[string, Record<string, string>, boolean]> = [
    ['an endpoint and available', { AGENTIKO_API_BASE_URL: 'https://agent.example/a2a' }, true],
    ['an endpoint and available "true"', { AGENTIKO_API_BASE_URL: 'https://agent.example/a2a', AGENTIKO_AVAILABLE: 'true' }, true],
    ['an endpoint and available "false"', { AGENTIKO_API_BASE_URL: 'https://agent.example/a2a', AGENTIKO_AVAILABLE: 'false' }, false],
    ['no endpoint', {}, false],
    ['an empty endpoint', { AGENTIKO_API_BASE_URL: '' }, false],
    ['the echo endpoint', { AGENTIKO_API_BASE_URL: 'echo' }, true],
    ['the echo endpoint, not available', { AGENTIKO_API_BASE_URL: 'echo', AGENTIKO_AVAILABLE: 'false' }, false],
  ]
  it.each(cases)('agree on %s', (_name, config, expected) => {
    expect(licensedByConfig(config)).toBe(expected)
    expect(providerLicensed(config)).toBe(expected)
  })

  it('differs only by the dev-only echo switch, which only the provider reads (and the flag still wins)', () => {
    vi.stubEnv('VITE_AUTOPILOT_ECHO', 'true')
    expect(licensedByConfig({})).toBe(false)
    expect(providerLicensed({})).toBe(true)
    expect(providerLicensed({ AGENTIKO_AVAILABLE: 'false' })).toBe(false)
  })
})
