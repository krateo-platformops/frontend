// @vitest-environment jsdom
/**
 * A cell's `secondaryText` (Table cell fields `secondaryColor` and `secondaryVariant: tag | inline`, and the column's `sortable`):
 * the colour of the second text, a tag beside the value ("changed"), a tag and a time the browser formats ("OK · 14 Dec, 04:30"),
 * and a column that opts out of sorting. Unset, each cell draws what it drew before.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

import { getColorCode } from '../../theme/palette'

import Table from './Table'
import type { TableWidgetData } from './Table'

// The texts below hold a date without its year, which is how a date of the current year is written: the clock stands in that year.
beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2026-12-28T12:00:00Z'), toFake: ['Date'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const data = (cell: Record<string, unknown>, column: Record<string, unknown> = {}) => ({
  columns: [{ title: 'name', valueKey: 'name', ...column }, { title: 'other', valueKey: 'other' }],
  dataSource: [
    [{ valueKey: 'name', ...cell }, { kind: 'jsonSchemaType', stringValue: 'b', type: 'string', valueKey: 'other' }],
    [{ kind: 'jsonSchemaType', stringValue: 'a', type: 'string', valueKey: 'name' }, { kind: 'jsonSchemaType', stringValue: 'a', type: 'string', valueKey: 'other' }],
  ],
}) as unknown as TableWidgetData

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter><Table resourcesRefs={{ items: [] }} uid='t' widgetData={widgetData} /></MemoryRouter>,
)
const string = { kind: 'jsonSchemaType', stringValue: 'config.yaml', type: 'string' }
const probe = (color: string) => {
  const el = document.createElement('span')
  el.style.color = color
  return el.style.color
}

describe('secondaryColor', () => {
  it('colours the second line with the palette name; without it the line has no inline colour', () => {
    const { container } = renderTable(data({ ...string, secondaryColor: 'red', secondaryText: 'required' }))
    expect((container.querySelector('[class*="lineSecondary"]') as HTMLElement).style.color).toBe(probe(getColorCode('red')))
    cleanup()
    const plain = renderTable(data({ ...string, secondaryText: 'required' }))
    expect((plain.container.querySelector('[class*="lineSecondary"]') as HTMLElement).style.color).toBe('')
  })

  it('colours the chip text too', () => {
    const { container } = renderTable(data({ ...string, secondaryColor: 'orange', secondaryText: 'tenant-a', secondaryVariant: 'chip' }))
    expect((container.querySelector('span[class*="_chip_"]') as HTMLElement).style.color).toBe(probe(getColorCode('orange')))
  })
})

describe('secondaryVariant: note', () => {
  it('is the same second line, but not in the monospace of the default one', () => {
    const { container } = renderTable(data({ ...string, secondaryText: 'Billed only once the price list includes it.', secondaryVariant: 'note' }))
    const line = container.querySelector('[class*="lineSecondary"]') as HTMLElement
    expect(line.textContent).toBe('Billed only once the price list includes it.')
    expect(line.className).toMatch(/lineNote/)
    cleanup()
    const plain = renderTable(data({ ...string, secondaryText: 'required' }))
    expect((plain.container.querySelector('[class*="lineSecondary"]') as HTMLElement).className).not.toMatch(/lineNote/)
  })
})

describe('secondaryVariant: tag', () => {
  it('draws the second text as a Tag beside the value, in the colour named', () => {
    const { container } = renderTable(data({ ...string, secondaryColor: 'orange', secondaryText: 'changed', secondaryVariant: 'tag' }))
    const tag = container.querySelector('.ant-tag') as HTMLElement
    expect(tag.textContent).toBe('changed')
    expect(tag.closest('td')?.textContent).toBe('config.yamlchanged')
    expect(container.querySelector('[class*="lineSecondary"]')).toBeNull()
  })
})

describe('secondaryVariant: inline', () => {
  const tag = { color: 'green', kind: 'tag', stringValue: 'OK' }

  it('a tag, a dot and the time the browser writes from the RFC 3339 token, on one line', () => {
    const { container } = renderTable(data({ ...tag, secondaryText: '{moment:2026-12-14T04:30:00Z}', secondaryVariant: 'inline' }))
    const cell = container.querySelector('[class*="inlineSecondary"]') as HTMLElement
    expect(cell.querySelector('.ant-tag')?.textContent).toBe('OK')
    expect(cell.textContent).toMatch(/^OK·\d{1,2} Dec,? \d{2}:\d{2}$/)
    expect(cell.textContent).not.toContain('{moment')
    expect(cell.querySelector('time')).not.toBeNull()
  })

  it('a time token in a second line is a time too', () => {
    const { container } = renderTable(data({ ...tag, secondaryText: '{moment:2026-12-14T04:30:00Z}' }))
    expect(container.querySelector('[class*="lineSecondary"]')?.textContent).not.toContain('{moment')
  })
})

describe('column sortable', () => {
  const sorters = (container: HTMLElement) => container.querySelectorAll('.ant-table-column-has-sorters').length

  it('unset: both columns sort, as always', () => {
    expect(sorters(renderTable(data(string)).container)).toBe(2)
  })

  it('false: that column has no sort control and a click on its header reorders nothing', () => {
    const { container } = renderTable(data(string, { sortable: false }))
    expect(sorters(container)).toBe(1)
    const header = [...container.querySelectorAll('th')].find((th) => th.textContent === 'name') as HTMLElement
    fireEvent.click(header)
    expect([...container.querySelectorAll('tbody tr.ant-table-row')].map((row) => row.querySelector('td')?.textContent)).toEqual(['config.yaml', 'a'])
  })

  it('true: the column sorts', () => {
    expect(sorters(renderTable(data(string, { sortable: true })).container)).toBe(2)
  })
})

describe('time tokens in the value of a cell', () => {
  const KEYED = 'No · maintenance: nightly-scale-down, suppressed until {moment:2026-12-19T04:00:00Z}'

  it.each([[true], [false]])('a string cell writes the token as a time (wrap %s)', (wrap) => {
    const { container } = renderTable(data({ kind: 'jsonSchemaType', stringValue: KEYED, type: 'string' }, { wrap }))
    const text = container.querySelector('tr.ant-table-row td')?.textContent ?? ''
    expect(text).not.toContain('{moment')
    expect(text).toMatch(/suppressed until \d{1,2} Dec,? \d{2}:\d{2}/)
    expect(container.querySelector('tr.ant-table-row td time')).not.toBeNull()
  })

  it('a tag cell does too', () => {
    const { container } = renderTable(data({ color: 'green', kind: 'tag', stringValue: 'until {moment:2026-12-19T04:00:00Z}' }))
    expect(container.querySelector('.ant-tag')?.textContent).not.toContain('{moment')
  })

  it('text with no token is the string it was', () => {
    expect(renderTable(data({ kind: 'jsonSchemaType', stringValue: 'plain {x}', type: 'string' })).container.querySelector('tr.ant-table-row td')?.textContent).toBe('plain {x}')
  })
})
