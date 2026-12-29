// @vitest-environment jsdom
/**
 * A list on a stream: it reads its widget again after the stream reopens, once and at its own moment, and an event
 * that arrives late takes its place in time.
 */
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ParentRefetchContext } from '../context/ParentRefetchContext'
import { WidgetTransportProvider, type WidgetTransport } from '../transport/widgetTransport'

import { RELOAD_SPREAD_MS, useSseStream } from './useSseStream'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { EVENTS_PUSH_API_BASE_URL: 'http://ev' } } }),
}))

type Subscriber = { onMessage: (raw: string) => void; onOpen?: (info: { reopened: boolean }) => void }
let subscriber: Subscriber
const transport = {
  live: true,
  session: {
    subscribeSse: (_url: string, _topic: string, given: Subscriber) => {
      subscriber = given
      return () => undefined
    },
  },
} as unknown as WidgetTransport

const reload = vi.fn()
const wrapper = ({ children }: { children: ReactNode }) => (
  <ParentRefetchContext.Provider value={reload}>
    <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
  </ParentRefetchContext.Provider>
)

const event = (name: string, lastTimestamp: string) => ({ involvedObject: { uid: name }, lastTimestamp, name })
const open = (initial: unknown[]) => renderHook(({ given }) => useSseStream<unknown>({ endpoint: '/notifications', initial: given, topic: 'krateo' }), { initialProps: { given: initial }, wrapper })
const emit = (item: unknown) => {
  act(() => { subscriber.onMessage(JSON.stringify(item)) })
}
const names = (items: unknown[]) => items.map((item) => (item as { name: string }).name)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  reload.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useSseStream', () => {
  it('reads again once per reopening, at its own moment, and not on the first open', () => {
    open([])
    act(() => { subscriber.onOpen?.({ reopened: false }) })
    act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    expect(reload).not.toHaveBeenCalled()

    act(() => {
      subscriber.onOpen?.({ reopened: true })
      subscriber.onOpen?.({ reopened: true })
    })
    act(() => { vi.advanceTimersByTime((RELOAD_SPREAD_MS / 2) - 1) })
    expect(reload).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('ten drops while a read runs make one more read after it, not ten on top of each other', async () => {
    let answer: () => void = () => undefined
    reload.mockImplementation(() => new Promise<void>((resolve) => { answer = resolve }))
    open([])
    const drop = () => {
      act(() => { subscriber.onOpen?.({ reopened: true }) })
      act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    }
    for (let i = 0; i < 10; i += 1) { drop() }
    expect(reload).toHaveBeenCalledTimes(1)
    await act(async () => {
      answer()
      await Promise.resolve()
    })
    act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    expect(reload).toHaveBeenCalledTimes(2)
    await act(async () => {
      answer()
      await Promise.resolve()
    })
    act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    expect(reload).toHaveBeenCalledTimes(2)
    reload.mockReset()
  })

  it('starts over from the new answer, with what arrived since on top', () => {
    const hook = open([event('a', '2026-01-01T10:00:00Z')])
    act(() => { subscriber.onOpen?.({ reopened: true }) })
    act(() => { vi.advanceTimersByTime(RELOAD_SPREAD_MS) })
    emit(event('c', '2026-01-01T10:02:00Z'))
    hook.rerender({ given: [event('b', '2026-01-01T10:01:00Z'), event('a', '2026-01-01T10:00:00Z')] })
    expect(names(hook.result.current.items)).toEqual(['c', 'b', 'a'])
  })

  it('puts an event that arrives late below the newer ones', () => {
    const hook = open([event('a', '2026-01-01T10:00:00Z')])
    emit(event('c', '2026-01-01T10:02:00Z'))
    emit(event('b', '2026-01-01T10:01:00Z'))
    expect(names(hook.result.current.items)).toEqual(['c', 'b', 'a'])
  })

  it('keeps the order of arrival for items that are not events', () => {
    const hook = open([{ name: 'a' }])
    emit({ name: 'b' })
    emit({ name: 'c' })
    expect(names(hook.result.current.items)).toEqual(['c', 'b', 'a'])
  })
})

/** The stream may send an event occurrence again (its last seconds, or what the widget's read already answered). */
describe('useSseStream — an occurrence sent again is listed once', () => {
  const held = { ...event('held', '2026-01-01T10:00:00Z'), count: 1, message: 'back-off', reason: 'BackOff' }

  it('skips what the list already holds, from the read or from the stream', () => {
    const { result } = open([held])
    const next = event('next', '2026-01-01T10:00:05Z')
    emit(held)
    emit(next)
    emit(next)
    emit(held)

    expect(names(result.current.items)).toEqual(['next', 'held'])
  })

  it('keeps a real repeat of the event, and a line that is not an event said twice', () => {
    const { result } = open([held])
    emit({ ...held, count: 2, lastTimestamp: '2026-01-01T10:00:05Z' })
    emit({ name: 'line' })
    emit({ name: 'line' })

    expect(names(result.current.items)).toEqual(['line', 'line', 'held', 'held'])
  })
})
