import { describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ order: [] as string[] }))

vi.mock('./context/configRead', () => ({
  startEarlyConfigRead: () => {
    calls.order.push('config')

    return { configJson: Promise.resolve({}), full: Promise.resolve({}) }
  },
}))
vi.mock('./otel/tracing', () => {
  calls.order.push('tracing')

  return { initTracing: () => undefined }
})

describe('startup.ts', () => {
  it('asks for the configuration and the tracing module together, when it is imported, before anything else is evaluated', async () => {
    const startup = await import('./startup')
    await expect(startup.tracingModule).resolves.toBeDefined()
    expect([...calls.order].sort()).toEqual(['config', 'tracing'])
  })
})
