// @vitest-environment jsdom
/**
 * The change and the token exchange go to the portal's own address, so with tracing on they carry W3C `traceparent`
 * like every other same-origin call (the REAL fetch instrumentation puts it there; nothing here writes it by hand).
 * Nothing else rides along: no `baggage`, no session id.
 */
import { context, propagation, trace } from '@opentelemetry/api'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import { FetchInstrumentation } from '@opentelemetry/instrumentation-fetch'
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createExchangeToken } from './exchangeToken'
import { createServiceCall } from './serviceCall'

const realFetch = globalThis.fetch
let sent: { headers: Headers; url: string }[] = []
let instrumentation: FetchInstrumentation | null = null

const install = () => {
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ headers: new Headers(init?.headers), url: input instanceof Request ? input.url : input.toString() })

    return Promise.resolve(new Response(JSON.stringify({ access_token: 'T' }), { status: 200 }))
  })
  const provider = new WebTracerProvider()
  provider.register({ propagator: new W3CTraceContextPropagator() })
  instrumentation = new FetchInstrumentation()
  instrumentation.setTracerProvider(provider)
}

beforeEach(() => {
  sent = []
  trace.disable()
  context.disable()
  propagation.disable()
})
afterEach(() => {
  instrumentation?.disable()
  instrumentation = null
  globalThis.fetch = realFetch
  trace.disable()
  context.disable()
  propagation.disable()
})

describe('trace context on the service call and the exchange', () => {
  it('the change carries traceparent, and no baggage and no session id', async () => {
    install()
    await createServiceCall({ groups: { prefix: '/identity/v1/groups' } }, { tokenFor: () => Promise.resolve('TOKEN') })('groups', { method: 'POST' })
    const [{ headers, url }] = sent
    expect(new URL(url, 'http://x').pathname).toBe('/identity/v1/groups')
    expect(headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/)
    expect(headers.get('baggage')).toBeNull()
    expect([...headers.keys()].filter((name) => /session/i.test(name))).toEqual([])
    expect(headers.get('authorization')).toBe('Bearer TOKEN')
  })

  it('the exchange, on the portal’s own address, carries it too', async () => {
    install()
    await createExchangeToken('/authn')('groups', 'STEPUP')
    const [{ headers, url }] = sent
    expect(new URL(url, 'http://x').pathname).toBe('/authn/exchange')
    expect(headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/)
    expect(headers.get('baggage')).toBeNull()
  })

  it('control: without the instrumentation there is none', async () => {
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ headers: new Headers(init?.headers), url: '' })

      return Promise.resolve(new Response('{}'))
    })
    await createServiceCall({ groups: { prefix: '/identity/v1/groups' } }, { tokenFor: () => Promise.resolve('T') })('groups', { method: 'POST' })
    expect(sent[0].headers.get('traceparent')).toBeNull()
  })
})
