/**
 * An answer snowplow served marked `stale` (`X-Snowplow-Serve-Outcome: stale`): one it kept although what it was made of has changed
 * since, as when its refresh failed. The read marks it, so the widget can say that it may be out of date (frontend#1525).
 */
import { describe, expect, it, vi } from 'vitest'

import { fetchWidgetPage, SERVE_OUTCOME_HEADER, type WidgetRead } from './widgetRequest'

vi.mock('./refreshSse', () => ({ recordRefreshHeaders: vi.fn() }))

const readAnswering = (headers: Record<string, string>): WidgetRead => ({
  extrasInBody: false,
  extrasParam: '',
  transport: { fetch: () => Promise.resolve(new Response(JSON.stringify({ kind: 'Statistic' }), { headers, status: 200 })), onUnauthorized: vi.fn() },
  url: 'http://sp/call?name=last-backup',
})

describe('fetchWidgetPage and the serve outcome', () => {
  it('marks an answer served stale', async () => {
    expect(await fetchWidgetPage(readAnswering({ [SERVE_OUTCOME_HEADER]: 'stale' }), {})).toMatchObject({ kind: 'Statistic', staleServe: true })
  })

  it.each([['fresh'], ['cold']])('leaves an answer served %s as it came', async (outcome) => {
    expect(await fetchWidgetPage(readAnswering({ [SERVE_OUTCOME_HEADER]: outcome }), {})).not.toHaveProperty('staleServe')
  })

  it('leaves an answer with no outcome as it came', async () => {
    expect(await fetchWidgetPage(readAnswering({}), {})).not.toHaveProperty('staleServe')
  })
})
