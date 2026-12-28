// @vitest-environment jsdom
/**
 * `krateo.page.ready` on the wire, through the REAL exporter, transport and batcher (`createRumSpanProcessor`, as exportLimits.test.ts):
 * the counts must travel as OTLP integers (`intValue`), the two flags as booleans (`boolValue`), the route and the navigation type as
 * strings, and the span carries no `http.request.method` or `http.response.status_code`. Only the network is a stub.
 */
import { context, propagation, trace } from '@opentelemetry/api'
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createRumSpanProcessor } from './exportLimits'
import { startPageReady } from './pageReady'

// The browser build of the exporter, as exportLimits.test.ts explains.
vi.mock('@opentelemetry/exporter-trace-otlp-http', async () => {
  const browser = await import('../../node_modules/@opentelemetry/exporter-trace-otlp-http/build/esm/platform/browser/OTLPTraceExporter.js')
  return { OTLPTraceExporter: browser.OTLPTraceExporter }
})

interface WireValue { boolValue?: boolean; intValue?: number | string; stringValue?: string }
interface WireSpan { attributes: { key: string; value: WireValue }[]; name: string; status?: { code?: number } }

let bodies: string[] = []
const realFetch = globalThis.fetch

const reset = () => {
  trace.disable()
  context.disable()
  propagation.disable()
}

beforeEach(() => {
  vi.useFakeTimers()
  bodies = []
  globalThis.fetch = vi.fn((_url: unknown, init?: RequestInit) => {
    bodies.push(new TextDecoder().decode(init?.body as Uint8Array))

    return Promise.resolve(new Response('{}', { status: 200 }))
  })
  reset()
  trace.setGlobalTracerProvider(new WebTracerProvider({ spanProcessors: [createRumSpanProcessor('http://localhost:3000/content/telemetry/v1/traces')] }))
})

afterEach(() => {
  vi.useRealTimers()
  globalThis.fetch = realFetch
  reset()
})

const allSpans = async (): Promise<WireSpan[]> => {
  await vi.advanceTimersByTimeAsync(6000)
  const parsed = JSON.parse(bodies[0]) as { resourceSpans: { scopeSpans: { spans: WireSpan[] }[] }[] }

  return parsed.resourceSpans.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans))
}
const attr = (span: WireSpan, key: string) => span.attributes.find((one) => one.key === key)?.value

describe('krateo.page.ready on the wire', () => {
  it('ready: the counts are ints, the route and the navigation type strings, and no http method or status', async () => {
    startPageReady({ navigation: 'in-app', route: '/compositions/:namespace/:name', startedAt: Date.now() }).ready({ errored: 1, widgets: 4 })
    const [span] = (await allSpans()) as [WireSpan]
    expect(span.name).toBe('krateo.page.ready')
    expect(attr(span, 'krateo.page.widgets')).toEqual({ intValue: 4 })
    expect(attr(span, 'krateo.page.widgets_errored')).toEqual({ intValue: 1 })
    expect(attr(span, 'http.route')).toEqual({ stringValue: '/compositions/:namespace/:name' })
    expect(attr(span, 'krateo.navigation.type')).toEqual({ stringValue: 'in-app' })
    expect(attr(span, 'krateo.page.app_version')).toEqual({ stringValue: __APP_VERSION__ })
    expect(attr(span, 'krateo.page.incomplete')).toBeUndefined()
    expect(attr(span, 'krateo.interaction.abandoned')).toBeUndefined()
    expect(attr(span, 'http.request.method')).toBeUndefined()
    expect(attr(span, 'http.response.status_code')).toBeUndefined()
    // UNSET: an errored widget is not a failed navigation.
    expect(span.status?.code ?? 0).toBe(0)
  })

  it('incomplete and abandoned are boolValue true, each alone', async () => {
    startPageReady({ navigation: 'hard', route: '/', startedAt: Date.now() }).incomplete({ errored: 0, widgets: 2 })
    startPageReady({ navigation: 'hard', route: '/', startedAt: Date.now() }).abandoned({ errored: 0, widgets: 1 })
    const spans = await allSpans()
    const [incomplete, abandoned] = spans as [WireSpan, WireSpan]
    expect(attr(incomplete, 'krateo.page.incomplete')).toEqual({ boolValue: true })
    expect(attr(incomplete, 'krateo.interaction.abandoned')).toBeUndefined()
    expect(attr(abandoned, 'krateo.interaction.abandoned')).toEqual({ boolValue: true })
    expect(attr(abandoned, 'krateo.page.incomplete')).toBeUndefined()
  })
})
