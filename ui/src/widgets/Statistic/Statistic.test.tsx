// @vitest-environment jsdom
/**
 * §6 (audit): a Statistic must distinguish a GENUINE computed value (including 0) from
 * data-missing. A null/undefined/empty value renders a muted em-dash; a real 0 renders "0".
 */

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Statistic from './Statistic'
import type { StatisticWidgetData } from './Statistic'

afterEach(cleanup)

function renderStat(data: Partial<StatisticWidgetData>) {
  const { container } = render(
    <Statistic
      resourcesRefs={{ items: [] }}
      uid='s'
      widget={{} as never}
      widgetData={{ ...data }}
    />,
  )
  return container.querySelector('.ant-statistic-content') as HTMLElement
}

describe('Statistic widget — genuine 0 vs data-missing (audit §6)', () => {
  it('a genuine 0 renders as "0" (not a missing marker)', () => {
    const el = renderStat({ value: 0 })
    expect(el.textContent).toContain('0')
    expect(el.textContent).not.toContain('—')
  })

  it('an empty value renders the muted em-dash', () => {
    const el = renderStat({ value: '' })
    expect(el.textContent).toContain('—')
  })

  it('a real numeric value renders normally', () => {
    const el = renderStat({ value: 42 })
    expect(el.textContent).toContain('42')
  })
})

describe('Statistic `format` ("Dates and ages", 2026-11-24)', () => {
  const NOW = Date.parse('2026-11-25T15:00:00Z')
  beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
  afterEach(() => { vi.useRealTimers() })

  it('an ISO value is written in its form, in the browser: never a jq "5m ago" frozen in the cache', () => {
    const el = renderStat({ format: 'ago', value: '2026-11-25T14:55:00Z' })
    expect(el.textContent).toBe('5 minutes ago')
    expect(el.querySelector('time')?.getAttribute('dateTime')).toBe('2026-11-25T14:55:00.000Z')
  })

  it('a value that is not a time, or no format, is shown as it came', () => {
    expect(renderStat({ format: 'ago', value: '5m ago' }).textContent).toBe('5m ago')
    cleanup()
    expect(renderStat({ value: '2026-11-25T14:55:00Z' }).querySelector('time')).toBeNull()
  })
})

describe('Statistic `countdownTo` (S10, 2026-12-02)', () => {
  const NOW = Date.parse('2026-12-02T15:00:00Z')
  beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] }) })
  afterEach(() => { vi.useRealTimers() })

  it('shows the time left under an hour as mm:ss', () => {
    expect(renderStat({ countdownTo: '2026-12-02T15:54:12Z' }).textContent).toBe('54:12')
  })

  it('shows hours from an hour up', () => {
    expect(renderStat({ countdownTo: '2026-12-02T16:04:12Z' }).textContent).toBe('1:04:12')
  })

  it('ticks in the browser', async () => {
    const el = renderStat({ countdownTo: '2026-12-02T15:00:10Z' })
    expect(el.textContent).toBe('00:10')
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(el.textContent).toBe('00:06')
  })

  it('shows zero once the time has passed', () => {
    expect(renderStat({ countdownTo: '2026-12-02T14:00:00Z' }).textContent).toBe('00:00')
  })

  it('ignores value and format while counting down, and a non-time falls back to value', () => {
    expect(renderStat({ countdownTo: '2026-12-02T15:00:30Z', format: 'ago', value: 'x' } as never).textContent).toBe('00:30')
    cleanup()
    expect(renderStat({ countdownTo: 'soon', value: 42 }).textContent).toContain('42')
  })

  it('needs no value', () => {
    expect(renderStat({ countdownTo: '2026-12-02T15:00:30Z' }).textContent).toBe('00:30')
  })
})

describe('Statistic widget — a text value takes the text size, a number keeps the numeral', () => {
  const rootOf = (data: Partial<StatisticWidgetData>) => renderStat(data).closest('.ant-statistic') as HTMLElement

  it.each(['In esecuzione', '4 su 4 in salute', '3 / 4', '99.9 %'])('"%s" is text', (value) => {
    cleanup()
    expect(rootOf({ value }).className).toMatch(/textValue/)
  })

  it.each([42, 0, -3, 1.5, '42', '1495', '-7', '12.50', '-'])('%s is a number, as antd reads it', (value) => {
    cleanup()
    expect(rootOf({ value }).className).not.toMatch(/textValue/)
  })

  it('the missing marker is not text', () => {
    expect(rootOf({ value: '' }).className).not.toMatch(/textValue/)
  })
})
