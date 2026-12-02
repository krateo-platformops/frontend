/**
 * Every widget read is a sample of the server's clock: its `Date` header (utils/clock). The page's time
 * words compare the server's instants with the viewer's clock corrected by it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clockOffsetMs, resetClockForTests } from '../utils/clock'

import { fetchWidgetPage, type WidgetRead } from './widgetRequest'

vi.mock('./refreshSse', () => ({ recordRefreshHeaders: vi.fn() }))

const BASE = Date.parse('2026-12-02T10:00:00Z')

const readAnswering = (headers: Record<string, string>, status = 200): WidgetRead => ({
  extrasInBody: false,
  extrasParam: '',
  transport: { fetch: () => Promise.resolve(new Response(JSON.stringify({ kind: 'Paragraph' }), { headers, status })), onUnauthorized: vi.fn() },
  url: 'http://sp/call?name=x',
})

beforeEach(() => {
  resetClockForTests()
  vi.useFakeTimers({ now: BASE })
})
afterEach(() => {
  resetClockForTests()
  vi.useRealTimers()
})

describe('fetchWidgetPage and the server\'s clock', () => {
  it('takes the offset from the response\'s Date, a cached body included', async () => {
    await fetchWidgetPage(readAnswering({ date: new Date(BASE + 90_000).toUTCString() }), {})
    expect(clockOffsetMs()).toBe(90_000)
  })

  it('a response with no Date leaves the viewer\'s clock as it is', async () => {
    await fetchWidgetPage(readAnswering({}), {})
    expect(clockOffsetMs()).toBe(0)
  })

  it('a failed read is no sample', async () => {
    await fetchWidgetPage(readAnswering({ date: new Date(BASE + 90_000).toUTCString() }, 500), {}).catch(() => undefined)
    expect(clockOffsetMs()).toBe(0)
  })
})
