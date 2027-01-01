// @vitest-environment jsdom
/** A widget whose answer counts by day is read a second time with the DAY of the session's value, and with nothing else about it. */
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { prefetchWidgets } from './prefetchChildren'
import { __resetRefreshEntries, getHeldDigest, getRefreshEntry, isReadUnanswered, sessionDayWidgetId } from './refreshSse'
import { fetchWidgetPage, type WidgetRead, WidgetReadTimeoutError, widgetQueryKey } from './widgetRequest'

const PREVIOUS = '2026-12-20T10:11:12Z'
const overview = { kind: 'Listy', status: { widgetData: { sessionPick: [{ days: { '2026-12-20': 2 }, into: 'a', key: 'a', value: 'previousLogin' }] } } }
const dayPart = { kind: 'Listy', status: { widgetData: { sessionPick: [] } } }

const answering = (...answers: (object | number)[]) => {
  const fetch = vi.fn()
  for (const answer of answers) {
    fetch.mockResolvedValueOnce(typeof answer === 'number' ? new Response('{}', { status: answer }) : new Response(JSON.stringify(answer), { status: 200 }))
  }
  return fetch
}
const read = (fetch: ReturnType<typeof vi.fn>): WidgetRead => ({
  extrasInBody: false, extrasParam: '{"view":"x"}', transport: { fetch: fetch as unknown as WidgetRead['transport']['fetch'], onUnauthorized: () => undefined }, url: 'http://snowplow.test/call?name=a',
})

afterEach(() => localStorage.clear())

describe('the second read of one day', () => {
  it('sends the UTC day and never the value', async () => {
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: PREVIOUS }))
    const fetch = answering(overview, dayPart)
    const widget = await fetchWidgetPage(read(fetch), {})
    expect(fetch).toHaveBeenCalledTimes(2)
    const asked = fetch.mock.calls.map(([url]) => String(url))
    expect(JSON.parse(new URL(asked[1]).searchParams.get('extras')!)).toEqual({ sessionDay: '2026-12-20', view: 'x' })
    expect(asked.join(' ')).not.toContain('10%3A11')
    expect(widget.sessionDayPart).toEqual({ day: '2026-12-20', widgetData: { sessionPick: [] } })
  })

  it('may be out of date by itself, and then the widget is', async () => {
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: PREVIOUS }))
    const headers = { 'X-Snowplow-Refresh-Digest': 'v1.day.old', 'X-Snowplow-Refresh-Key': 'k-day' }
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(overview))).mockResolvedValueOnce(new Response(JSON.stringify(dayPart), { headers }))
    expect(await fetchWidgetPage(read(fetch), {})).toMatchObject({ mayBeOld: true, sessionDayPart: { day: '2026-12-20' } })
  })

  it('is not made without a previous sign-in', async () => {
    const fetch = answering(overview)
    expect((await fetchWidgetPage(read(fetch), {})).sessionDayPart).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps the widget when it fails', async () => {
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: PREVIOUS }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const widget = await fetchWidgetPage(read(answering(overview, 500)), {})
    expect(widget.sessionDayPart).toEqual({ day: '2026-12-20', widgetData: null })
    vi.restoreAllMocks()
  })
})

describe('the deadline of the two reads', () => {
  type Half = 'day' | 'main'
  /** Answers of the two halves; one that hangs ends with its signal only. */
  const halves = (hangs: Half) => vi.fn((url: string, init?: RequestInit) => {
    const half: Half = url.includes('sessionDay') ? 'day' : 'main'
    if (half === hangs) {
      return new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener('abort', () => { reject(init!.signal!.reason as Error) })
      })
    }
    const headers = { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${half}`, 'X-Snowplow-Refresh-Key': `key-${half}` }
    return Promise.resolve(new Response(JSON.stringify(half === 'day' ? dayPart : overview), { headers, status: 200 }))
  })
  const URL_OF = 'http://snowplow.test/call?apiVersion=g%2Fv1&resource=r&name=a'
  const armedRead = (fetch: ReturnType<typeof halves>): WidgetRead => ({ ...read(fetch), refreshWidgetId: 'w', url: URL_OF })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: PREVIOUS }))
  })
  afterEach(() => {
    __resetRefreshEntries()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('a day read that hangs: the widget comes at 30 s without the part, which counts as unanswered', async () => {
    const answered = vi.fn()
    void fetchWidgetPage(armedRead(halves('day')), {}).then(answered)
    await vi.advanceTimersByTimeAsync(29_900)
    expect(answered).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(answered).toHaveBeenCalledWith(expect.objectContaining({ sessionDayPart: { day: '2026-12-20', widgetData: null } }))
    expect(getHeldDigest('w', 'key-main')).toBe('v1.main')
    expect(isReadUnanswered('w')).toBe(false)
    expect(isReadUnanswered(sessionDayWidgetId('w'))).toBe(true)
    expect(getRefreshEntry(sessionDayWidgetId('w'))?.coords.extras).toEqual({ sessionDay: '2026-12-20', view: 'x' })
  })

  it('a widget whose own read hangs fails at 30 s, as ever, and no day is asked for', async () => {
    const fetch = halves('main')
    const failed = vi.fn()
    void fetchWidgetPage(armedRead(fetch), {}).catch(failed)
    await vi.advanceTimersByTimeAsync(29_900)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(failed).toHaveBeenCalledWith(expect.any(WidgetReadTimeoutError))
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('a page left during the day read: cancelled, nothing is held', async () => {
    const page = new AbortController()
    const fetch = halves('day')
    const failed = vi.fn()
    void fetchWidgetPage(armedRead(fetch), {}, page.signal).catch(failed)
    await vi.advanceTimersByTimeAsync(1000)
    expect(getHeldDigest('w', 'key-main')).toBe('v1.main')
    page.abort()
    await vi.advanceTimersByTimeAsync(0)
    expect(failed).toHaveBeenCalledTimes(1)
    expect((fetch.mock.calls[1][1]!.signal!).aborted).toBe(true)
    expect(getHeldDigest('w', 'key-main')).toBeUndefined()
    expect(getRefreshEntry(sessionDayWidgetId('w'))).toBeUndefined()
  })

  it('a prefetch by the parent has the widget at 30 s too', async () => {
    const queryClient = new QueryClient()
    const fetch = halves('day')
    const endpoint = '/call?apiVersion=g%2Fv1&resource=r&name=a'
    prefetchWidgets(queryClient, [endpoint], { baseUrl: 'http://snowplow.test', childExtrasParam: '{"view":"x"}', extrasInBody: false, isWanted: () => true, liveRefresh: true, search: new URLSearchParams(), transport: { fetch, onUnauthorized: () => undefined } })
    await vi.advanceTimersByTimeAsync(30_000)
    const key = widgetQueryKey(endpoint, '{"view":"x"}')
    expect(queryClient.getQueryData(key)).toMatchObject({ pages: [{ kind: 'Listy', sessionDayPart: { widgetData: null } }] })
    expect(isReadUnanswered(sessionDayWidgetId(JSON.stringify(key)))).toBe(true)
    queryClient.clear()
  })
})
