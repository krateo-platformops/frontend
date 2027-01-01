/**
 * An answer that says of itself that it may be out of date: its digest ends in `.old` (snowplow refresh_digest.go). The read marks it. Nothing
 * else marks an answer, `X-Snowplow-Serve-Outcome` neither.
 */
import { describe, expect, it, vi } from 'vitest'

import { fetchWidgetPage, saysMayBeOld, type WidgetRead } from './widgetRequest'

vi.mock('./refreshSse', () => ({ recordRefreshHeaders: vi.fn() }))

const KEY = { 'X-Snowplow-Refresh-Key': 'k1' }
const OLD = { ...KEY, 'X-Snowplow-Refresh-Digest': 'v1.0a8f.old' }

const readAnswering = (...answers: { body?: unknown; headers: Record<string, string> }[]): WidgetRead => {
  let at = 0
  return {
    extrasInBody: false,
    extrasParam: '',
    transport: {
      fetch: () => {
        const { body = { kind: 'Statistic' }, headers } = answers[Math.min(at, answers.length - 1)]
        at += 1
        return Promise.resolve(new Response(JSON.stringify(body), { headers, status: 200 }))
      },
      onUnauthorized: vi.fn(),
    },
    url: 'http://sp/call?name=last-backup',
  }
}

describe('fetchWidgetPage and an answer that may be out of date', () => {
  it('marks an answer whose digest ends in `.old`', async () => {
    expect(await fetchWidgetPage(readAnswering({ headers: OLD }), {})).toMatchObject({ kind: 'Statistic', mayBeOld: true })
  })

  it.each<[string, Record<string, string>]>([
    ['a digest without the ending', { ...KEY, 'X-Snowplow-Refresh-Digest': 'v1.0a8f' }],
    ['the outcome `stale` and a digest without the ending', { ...KEY, 'X-Snowplow-Refresh-Digest': 'v1.0a8f', 'X-Snowplow-Serve-Outcome': 'stale' }],
    ['the outcome `stale` and no digest', { 'X-Snowplow-Serve-Outcome': 'stale' }],
    ['a digest with the ending and no key', { 'X-Snowplow-Refresh-Digest': 'v1.0a8f.old' }],
    ['a key and no digest', KEY],
    ['none of the headers', {}],
  ])('leaves %s as it came', async (_case, headers) => {
    expect(await fetchWidgetPage(readAnswering({ headers }), {})).toEqual({ kind: 'Statistic' })
  })

  it('takes the ending only at the end', () => {
    expect(saysMayBeOld(new Headers({ ...KEY, 'X-Snowplow-Refresh-Digest': 'v1.old.0a8f' }))).toBe(false)
  })
})
