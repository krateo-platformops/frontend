// @vitest-environment jsdom
/**
 * THE `service` CALL IS THE SIGNED-IN TRANSPORT'S, AND ONLY THAT. A `service` action changes something in a
 * service WITH the person's token, so it exists only where the token does:
 *  - the signed-in transport carries it, bound to config `SERVICE_ACTIONS`; an install that lists nothing refuses
 *    every call; the PUBLIC_POST_PATHS list is no way in;
 *  - the anonymous transport (the context default, what a public page gets) has none at all.
 */
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../public/anonymousTransport'

import { ServiceCallRefused } from './serviceCall'
import { SignedInTransportProvider } from './signedInTransport'
import { useWidgetTransport, type WidgetTransport } from './widgetTransport'

const mockApi = vi.hoisted((): { api: Record<string, unknown> } => ({ api: {} }))

vi.mock('../utils/getAccessToken', () => ({
  getAccessToken: () => 'SYNTHETIC-TOKEN',
  invalidateAccessTokenCache: vi.fn(),
  onAccessTokenInvalidated: () => () => undefined,
}))
vi.mock('../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: mockApi.api } }) }))

const fetchMock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response('{}', { status: 200 })))

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  mockApi.api = { AUTHN_API_BASE_URL: 'https://authn.test' }
})
afterEach(() => { vi.unstubAllGlobals() })

const signedIn = (): WidgetTransport => {
  let captured: WidgetTransport | undefined
  const Probe = () => {
    captured = useWidgetTransport()
    return null
  }
  render(<SignedInTransportProvider><Probe /></SignedInTransportProvider>)
  if (!captured) { throw new Error('no transport') }
  return captured
}

describe('the signed-in transport’s service call', () => {
  it('sends to a listed service under its prefix, with the session’s token in Authorization only', async () => {
    mockApi.api = { SERVICE_ACTIONS: '{"groups":{"prefix":"/groups/api/v1"}}' }
    await signedIn().service!('groups', { method: 'DELETE', path: '/groups/7', query: { people: '5' } })
    const [[url, init]] = fetchMock.mock.calls
    expect(url).toBe('/groups/api/v1/groups/7?people=5')
    expect(init).toMatchObject({ credentials: 'omit', method: 'DELETE' })
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer SYNTHETIC-TOKEN')
    expect(init?.redirect).toBe('error')
  })

  it('an install that lists no service refuses every call, and sends nothing', async () => {
    await expect(signedIn().service!('groups', { method: 'POST', path: '/x' })).rejects.toBeInstanceOf(ServiceCallRefused)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('PUBLIC_POST_PATHS is no way in: a path it lists is not a service', async () => {
    mockApi.api = { PUBLIC_POST_PATHS: '/request-access/api/v1/' }
    await expect(signedIn().service!('request-access', { method: 'POST', path: '/x' })).rejects.toBeInstanceOf(ServiceCallRefused)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('an entry with an audience sends the STEP-UP token to the exchange only (never the session’s), then the exchanged one to the service', async () => {
    mockApi.api = { AUTHN_API_BASE_URL: 'https://authn.test', SERVICE_ACTIONS: { groups: { acr: 'gold', audience: 'groups', maxAgeSeconds: 300, prefix: '/groups/api/v1' } } }
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({ access_token: 'EXCHANGED', token_type: 'Bearer' }))))
    await signedIn().service!('groups', { method: 'POST', path: '/x', stepUpToken: 'STEPUP' })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://authn.test/exchange', '/groups/api/v1/x'])
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer STEPUP')
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('SYNTHETIC-TOKEN')
    expect(fetchMock.mock.calls.every(([, init]) => init?.redirect === 'error' && init?.credentials === 'omit')).toBe(true)
    expect((fetchMock.mock.calls[1][1]?.headers as Record<string, string>).Authorization).toBe('Bearer EXCHANGED')
  })
})

describe('the anonymous transport has no service call', () => {
  it('so a public page cannot make one', () => {
    expect(createAnonymousTransport().service).toBeUndefined()
  })

  it('and neither does the context default, for a widget with no provider above it', () => {
    let captured: WidgetTransport | undefined
    const Probe = () => {
      captured = useWidgetTransport()
      return null
    }
    render(<Probe />)
    expect(captured?.service).toBeUndefined()
    expect(captured?.writes).toBe(false)
  })
})
