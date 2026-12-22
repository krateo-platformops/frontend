// @vitest-environment jsdom
/**
 * The read-loop span, as the EXPORT side sees it: produced through a real `WebTracerProvider` and the real
 * `ContractSpanProcessor`, captured where `BatchSpanProcessor` stands. A name the contract does not export never reaches the recorder.
 */
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { type ReadableSpan, type SpanProcessor, WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ContractSpanProcessor } from '../otel/spanContract'

import { READ_LOOP_SPAN, READ_LOOP_TRACER, recordReadLoop } from './readLoopTelemetry'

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
    recordReadLoop(report)
    expect(recorded.map(({ name }) => name)).toEqual(['krateo.widget.read.loop'])
    expect(READ_LOOP_SPAN).toBe('krateo.widget.read.loop')
    expect(recorded[0].instrumentationScope.name).toBe(READ_LOOP_TRACER)
    expect(recorded[0].status.code).toBe(SpanStatusCode.ERROR)
  })

  it('carries the widget, the page without its query, the names of the parameters and the count: nothing else', () => {
    recordReadLoop(report)
    expect(recorded[0].attributes).toEqual({
      'krateo.read_loop.changes': 9,
      'krateo.read_loop.page': '/costs',
      'krateo.read_loop.params': 'month,range',
      'krateo.widget.name': 'costs-month',
      'krateo.widget.namespace': 'tenant-acme',
      'krateo.widget.resource': 'selects',
    })
  })

  it('without a traces endpoint nothing happens', () => {
    trace.disable()
    expect(() => { recordReadLoop(report) }).not.toThrow()
    expect(recorded).toHaveLength(0)
  })
})
