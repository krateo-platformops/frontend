// @vitest-environment jsdom
/**
 * The `meter` cell kind: a quantity against its limit, a plain thin progress bar beneath its written reading.
 *
 * It is NOT `bar`, the reconciliation gauge (a hatched remainder and a target tick at 100%): a meter has no goal at
 * the end of it. It is named by its reading, announces its percent, takes its colour from the cell (the neutral gray
 * when there is none) and sorts by its percent. A `bar` cell, and a table with no meter, are drawn as they were.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
import { getCellSortValue } from './tableSorting'

afterEach(cleanup)

type Cell = Record<string, unknown>
const meter = (extra: Cell = {}): Cell => ({ kind: 'meter', stringValue: '50', valueKey: 'cpu', ...extra })

const renderMeters = (cells: Cell[], kind = 'meter') => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='t'
        widget={{} as never}
        widgetData={{
          columns: [{ title: 'CPU', valueKey: 'cpu' }],
          dataSource: cells.map((cell) => [{ ...cell, kind }]),
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

const bars = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[role="progressbar"]')]

describe('Table meter cell', () => {
  it('writes the reading above a progress bar that announces its percent and is named by the reading', () => {
    const { container } = renderMeters([meter({ label: '4 of 8 cores', stringValue: '50' })])
    expect(container.textContent).toContain('4 of 8 cores')
    const [bar] = bars(container)
    expect(bar.getAttribute('aria-valuenow')).toBe('50')
    expect(bar.getAttribute('aria-label')).toBe('4 of 8 cores')
  })

  it('with no reading, the bar is named by its column title', () => {
    const { container } = renderMeters([meter({ stringValue: '30' })])
    expect(bars(container)[0].getAttribute('aria-label')).toBe('CPU')
  })

  it('is the cell\'s colour, the neutral gray when it has none', () => {
    const { container } = renderMeters([meter({ color: 'orange' }), meter(), meter({ color: 'red' })])
    const fills = [...container.querySelectorAll<HTMLElement>('.ant-progress-track')].map((node) => node.style.getPropertyValue('--progress-line-stroke-color').toLowerCase())
    expect(fills).toEqual([getColorCode('orange'), getColorCode('gray'), getColorCode('red')].map((color) => color.toLowerCase()))
  })

  it('clamps a percent past 100 or below 0 and reads anything else as 0', () => {
    const { container } = renderMeters([meter({ stringValue: '250' }), meter({ stringValue: '-5' }), meter({ stringValue: 'x' }), meter({ stringValue: undefined })])
    expect(bars(container).map((bar) => bar.getAttribute('aria-valuenow'))).toEqual(['100', '0', '0', '0'])
  })

  it('draws no hatch or target tick: it is not the reconciliation gauge', () => {
    const meters = renderMeters([meter()]).container
    expect(meters.querySelector('[class*="railBar"]')).toBeNull()
    cleanup()
    const gauge = renderMeters([meter()], 'bar').container
    expect(gauge.querySelector('[class*="railBar"]')).not.toBeNull()
  })

  it('shows an explicit tooltip on the cell, as the other bar cells do', () => {
    const { container } = renderMeters([meter({ label: '7.5 of 8 cores', tooltip: '94% of the limit' })])
    expect(container.querySelector('[aria-label="7.5 of 8 cores"]')).not.toBeNull()
  })

  it('sorts by its percent', () => {
    expect(getCellSortValue(meter({ stringValue: '94' }) as never)).toBe(94)
    expect(getCellSortValue(meter({ stringValue: 'x' }) as never)).toBeUndefined()
    expect(getCellSortValue(meter({ stringValue: undefined }) as never)).toBeUndefined()
  })
})
