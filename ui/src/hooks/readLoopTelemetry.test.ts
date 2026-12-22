// @vitest-environment jsdom
/**
 * The read-loop span, as the EXPORT side sees it: produced through a real `WebTracerProvider` and the real
 * `ContractSpanProcessor`, captured where `BatchSpanProcessor` stands. A name the contract does not export never reaches the recorder.
 */
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { type ReadableSpan, type SpanProcessor, WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ContractSpanProcessor } from '../otel/spanContract'

import { MAX_SPAN_PARAMS, READ_LOOP_SPAN, READ_LOOP_TRACER, recordReadLoop, spanParamNames } from './readLoopTelemetry'

let recorded: ReadableSpan[] = []
const recorder = (): SpanProcessor => ({
  forceFlush: () => Promise.resolve(),
  onEnd: (span) => { recorded.push(span) },
  onStart: () => undefined,
  shutdown: () => Promise.resolve(),
})

beforeEach(() => {
  recorded = []
  trace.disable()
  trace.setGlobalTracerProvider(new WebTracerProvider({ spanProcessors: [new ContractSpanProcessor(recorder(), 'https://portal.krateo.dev/content')] }))
})
afterEach(() => { trace.disable() })

const report = {
  changes: 9,
  names: ['month', 'range'],
  page: '/costs',
  returns: 4,
  widget: '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=costs-month&namespace=tenant-acme',
}

describe('the read-loop span', () => {
  it('is exported under its name, marked as a fault', () => {
    recordReadLoop(report, '/costs/:id')
    expect(recorded.map(({ name }) => name)).toEqual(['krateo.widget.read.loop'])
    expect(READ_LOOP_SPAN).toBe('krateo.widget.read.loop')
    expect(recorded[0].instrumentationScope.name).toBe(READ_LOOP_TRACER)
    expect(recorded[0].status).toEqual({ code: SpanStatusCode.ERROR })
    expect(recorded[0].events).toHaveLength(0)
    expect(recorded[0].links).toHaveLength(0)
  })

  it('carries the widget, the page without its query, the names of the parameters and the count: nothing else', () => {
    recordReadLoop(report, '/costs/:id')
    expect(recorded[0].attributes).toEqual({
      'http.route': '/costs/:id',
      'krateo.read_loop.changes': 9,
      'krateo.read_loop.params': ['month', 'range'],
      'krateo.widget.name': 'costs-month',
      'krateo.widget.namespace': 'tenant-acme',
      'krateo.widget.resource': 'selects',
    })
  })

  it('names: plain, sorted, once each, at most eight', () => {
    expect(spanParamNames(['range', 'month', 'month', 'bad name', '1x', 'a'.repeat(65), 'ok_1.x-y'])).toEqual(['month', 'ok_1.x-y', 'range'])
    const many = Array.from({ length: 12 }, (_, index) => `p${String(index).padStart(2, '0')}`)
    expect(spanParamNames(many)).toHaveLength(MAX_SPAN_PARAMS)
  })

  it('the number of changes is an integer from 1 to 25', () => {
    recordReadLoop({ ...report, changes: 400 }, '/costs')
    recordReadLoop({ ...report, changes: 0 }, '/costs')
    expect(recorded.map((span) => span.attributes['krateo.read_loop.changes'])).toEqual([25, 1])
  })

  it('no templated route, no span: the real path never goes out', () => {
    recordReadLoop(report, null)
    expect(recorded).toHaveLength(0)
    recordReadLoop(report, '/costs/:id')
    expect(JSON.stringify(recorded[0].attributes)).not.toContain('tenant-acme/')
  })

  it('without a traces endpoint nothing happens', () => {
    trace.disable()
    expect(() => { recordReadLoop(report, '/costs/:id') }).not.toThrow()
    expect(recorded).toHaveLength(0)
  })
})
