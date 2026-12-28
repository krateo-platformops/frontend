// @vitest-environment jsdom
/**
 * `queryParamFrom` / `queryParamTo`: the window is read from and written to the two query params the template names, as RFC 3339
 * times (whole days, in the viewer's zone), and the picker's own `from` / `to` / `range` are left alone. Unset, the picker keeps
 * writing `from` / `to` (epoch seconds) and `range=custom`.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import dayjs from 'dayjs'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

import RangePicker, { type RangePickerWidgetData } from './RangePicker'

afterEach(cleanup)

const Where = () => <output data-testid='where'>{useLocation().search}</output>

const draw = (widgetData: RangePickerWidgetData, url: string) => {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <RangePicker resourcesRefs={{ items: [] }} uid='r' widget={{} as never} widgetData={widgetData} />
      <Where />
    </MemoryRouter>,
  )
  const inputs = [...view.container.querySelectorAll<HTMLInputElement>('.ant-picker-input input')]
  const search = () => new URLSearchParams(view.getByTestId('where').textContent ?? '')
  return { inputs, search }
}

const pick = (inputs: HTMLInputElement[], start: string, end: string) => {
  fireEvent.mouseDown(inputs[0])
  fireEvent.focus(inputs[0])
  fireEvent.change(inputs[0], { target: { value: start } })
  fireEvent.keyDown(inputs[0], { key: 'Enter' })
  fireEvent.change(inputs[1], { target: { value: end } })
  fireEvent.keyDown(inputs[1], { key: 'Enter' })
}

const named = { format: 'YYYY-MM-DD', queryParamFrom: 'costFrom', queryParamTo: 'costTo' } as RangePickerWidgetData

describe('RangePicker with queryParamFrom and queryParamTo', () => {
  it('shows the window the address holds, written as RFC 3339', () => {
    // The times are written in the machine's own zone, as the picker writes them, so the test holds in any zone.
    const [from, to] = [dayjs('2026-12-01').startOf('day').format(), dayjs('2026-12-15').endOf('day').format()]
    const { inputs } = draw(named, `/?${new URLSearchParams({ costFrom: from, costTo: to })}`)
    expect(inputs.map((input) => input.value)).toEqual(['2026-12-01', '2026-12-15'])
  })

  it('writes the chosen days to the two named params, as RFC 3339 times, and leaves from / to / range alone', () => {
    const { inputs, search } = draw(named, '/?other=1')
    pick(inputs, '2026-12-01', '2026-12-15')
    const params = search()
    expect(params.get('costFrom')).toMatch(/^2026-12-01T00:00:00(Z|[+-]\d\d:\d\d)$/)
    expect(params.get('costTo')).toMatch(/^2026-12-15T23:59:59(Z|[+-]\d\d:\d\d)$/)
    expect(params.get('other')).toBe('1')
    expect(params.has('from') || params.has('to') || params.has('range')).toBe(false)
  })

  it('clearing removes the two named params only', () => {
    const { inputs, search } = draw({ ...named, allowClear: true }, '/?costFrom=2026-12-01T00:00:00Z&costTo=2026-12-15T23:59:59Z&other=1')
    fireEvent.mouseDown(inputs[0])
    const clear = document.querySelector('.ant-picker-clear')
    expect(clear).not.toBeNull()
    fireEvent.mouseDown(clear as Element)
    fireEvent.click(clear as Element)
    const params = search()
    expect(params.has('costFrom')).toBe(false)
    expect(params.has('costTo')).toBe(false)
    expect(params.get('other')).toBe('1')
  })

  it('ignores from / to in the address when the params are named', () => {
    const { inputs } = draw(named, '/?from=1764547200&to=1765756799')
    expect(inputs.map((input) => input.value)).toEqual(['', ''])
  })

  it('a value that is not a time shows an empty picker', () => {
    const { inputs } = draw(named, '/?costFrom=yesterday&costTo=today')
    expect(inputs.map((input) => input.value)).toEqual(['', ''])
  })
})

describe('RangePicker without them (unchanged)', () => {
  it('writes from / to as epoch seconds and range=custom', () => {
    const { inputs, search } = draw({ format: 'YYYY-MM-DD' }, '/')
    pick(inputs, '2026-12-01', '2026-12-15')
    const params = search()
    expect(params.get('range')).toBe('custom')
    expect(Number(params.get('from'))).toBeGreaterThan(1_700_000_000)
    expect(Number(params.get('to'))).toBeGreaterThan(Number(params.get('from')))
  })

  it('shows the dates only when the address says range=custom or says no range', () => {
    const [from, to] = [String(dayjs('2026-12-01').startOf('day').unix()), String(dayjs('2026-12-15').endOf('day').unix())]
    const shown = (query: string) => draw({}, `/?${query}`).inputs.map((input) => input.value)
    expect(shown(`from=${from}&to=${to}`)).not.toEqual(['', ''])
    expect(shown(`range=custom&from=${from}&to=${to}`)).not.toEqual(['', ''])
    // A Select or a Segmented on the same page wrote a preset: its from and to are the old dates and must not be shown.
    expect(shown(`range=24h&from=${from}&to=${to}`)).toEqual(['', ''])
    cleanup()
    expect(shown(`range=7d&from=${from}&to=${to}`)).toEqual(['', ''])
  })

  it('names only one of the two: the picker stays on from / to', () => {
    const { inputs, search } = draw({ format: 'YYYY-MM-DD', queryParamFrom: 'costFrom' }, '/')
    pick(inputs, '2026-12-01', '2026-12-15')
    expect(search().get('range')).toBe('custom')
    expect(search().has('costFrom')).toBe(false)
  })
})
