import { describe, expect, it, vi } from 'vitest'

import { bootstrapTracing } from './bootstrapTracing'

const API_ON = { api: { OTEL_COLLECTOR_URL: 'https://portal.invalid/telemetry/v1/traces' } }

describe('bootstrapTracing: tracing is in place before the page mounts, so the first reads carry their trace headers', () => {
  it('initialises tracing with the configuration BEFORE it resolves (the caller mounts after)', async () => {
    const order: string[] = []
    const initTracing = vi.fn(() => { order.push('init') })
    await bootstrapTracing(Promise.resolve(API_ON), Promise.resolve({ initTracing })).finally(() => { order.push('mount') })
    expect(order).toEqual(['init', 'mount'])
    expect(initTracing).toHaveBeenCalledWith(API_ON)
  })

  it('waits for a tracing module that arrives AFTER the configuration: mount is not reached first', async () => {
    const order: string[] = []
    let arrive!: (module: { initTracing: () => void }) => void
    const tracing = new Promise<{ initTracing: () => void }>((resolve) => { arrive = resolve })
    const done = bootstrapTracing(Promise.resolve(API_ON), tracing).finally(() => { order.push('mount') })
    await Promise.resolve()
    await Promise.resolve()
    expect(order).toEqual([])
    arrive({ initTracing: () => { order.push('init') } })
    await done
    expect(order).toEqual(['init', 'mount'])
  })

  it('does nothing without a traces endpoint, and does not wait for the module', async () => {
    const initTracing = vi.fn()
    await bootstrapTracing(Promise.resolve({ api: {} }), new Promise(() => undefined))
    expect(initTracing).not.toHaveBeenCalled()
  })

  it('a configuration that did not load, or a module that did not, never stops the page from mounting', async () => {
    const initTracing = vi.fn()
    await expect(bootstrapTracing(Promise.reject(new Error('no config')), Promise.resolve({ initTracing }))).resolves.toBeUndefined()
    await expect(bootstrapTracing(Promise.resolve(API_ON), Promise.reject(new Error('no chunk')))).resolves.toBeUndefined()
    expect(initTracing).not.toHaveBeenCalled()
  })
})
