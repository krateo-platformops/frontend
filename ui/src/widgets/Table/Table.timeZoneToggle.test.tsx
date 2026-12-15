// @vitest-environment jsdom
/**
 * Column `timeZoneToggle`: the header carries a small button that switches the column's times between the
 * viewer's zone and UTC. Unset, no button and the cells are as they were.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('react-router', async (importOriginal) => ({ ...(await importOriginal<typeof ReactRouter>()), useNavigate: () => vi.fn() }))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { formatMoment } from '../../utils/dateFormat'

import Table from './Table'
import type { TableWidgetData } from './Table'

const WHEN = '2026-10-06T23:35:04Z'
const NOW = Date.parse('2026-11-25T15:00:00Z')
const cell = (valueKey: string, extra: Record<string, unknown>) => ({ kind: 'jsonSchemaType', type: 'string', valueKey, ...extra })

// A viewer west of Greenwich, so "the viewer's zone" and UTC read differently whatever machine runs this.
beforeAll(() => { process.env.TZ = 'America/New_York' })
beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const renderTable = (column: Record<string, unknown>) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='zone'
        widget={{} as never}
        widgetData={{
          columns: [{ title: 'Name', valueKey: 'name' }, { title: 'When', valueKey: 'when', ...column }],
          dataSource: [[cell('name', { stringValue: 'a' }), cell('when', { format: 'moment', stringValue: WHEN })]],
          resizableColumns: false,
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

describe('Table column timeZoneToggle', () => {
  it('starts in the viewer\'s zone, with a button that offers UTC', () => {
    expect(formatMoment(WHEN)).not.toBe(formatMoment(WHEN, { timeZone: 'UTC' }))
    renderTable({ timeZoneToggle: true })
    expect(screen.getByText(formatMoment(WHEN))).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Local, switch to UTC' })
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('pressing it writes the column in UTC, and pressing again returns to the viewer\'s zone', () => {
    renderTable({ timeZoneToggle: true })
    fireEvent.click(screen.getByRole('button', { name: 'Local, switch to UTC' }))
    expect(screen.getByText(formatMoment(WHEN, { timeZone: 'UTC' }))).toBeTruthy()
    const back = screen.getByRole('button', { name: 'UTC, switch to local time' })
    expect(back.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(back)
    expect(screen.getByText(formatMoment(WHEN))).toBeTruthy()
  })

  it('the button does not sort the column', () => {
    const { container } = renderTable({ timeZoneToggle: true })
    fireEvent.click(screen.getByRole('button', { name: 'Local, switch to UTC' }))
    expect(container.querySelector('th.ant-table-column-sort')).toBeNull()
  })

  it('the accessible name starts with the visible word (WCAG 2.5.3)', () => {
    renderTable({ timeZoneToggle: true })
    const button = screen.getByRole('button', { name: /switch to UTC/ })
    expect(button.getAttribute('aria-label')!.startsWith(button.textContent)).toBe(true)
    fireEvent.click(button)
    const back = screen.getByRole('button', { name: /switch to local time/ })
    expect(back.getAttribute('aria-label')!.startsWith(back.textContent)).toBe(true)
  })

  it('the switch is not inside antd\'s aria-hidden measuring row', () => {
    const { container } = renderTable({ timeZoneToggle: true })
    expect(container.querySelectorAll('tr[aria-hidden="true"] button')).toHaveLength(0)
    expect(container.querySelectorAll('thead button')).toHaveLength(1)
  })

  it('unset, there is no button', () => {
    renderTable({})
    expect(screen.queryByRole('button')).toBeNull()
  })
})
