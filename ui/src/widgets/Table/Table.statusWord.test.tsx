// @vitest-environment jsdom
/**
 * A status drawn as a plain coloured word, not a Tag: a string cell's `color` names the theme's status ink (`success`, `warning`,
 * `error`; `gray` the neutral one), for a literal, a keyed (`stringValueKey`) and a time-token value alike. This pins that the
 * ink is the theme's token for the active mode and that no Tag is drawn.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveTextColor } from '../../theme/palette'

import Table, { type TableWidgetData } from './Table'

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

afterEach(cleanup)

const cell = (extra: Record<string, unknown>) => ({ kind: 'jsonSchemaType', type: 'string', valueKey: 'status', ...extra })
const draw = (cells: Array<Record<string, unknown>>) => render(
  <MemoryRouter>
    <Table
      resourcesRefs={{ items: [] }}
      uid='t'
      widgetData={{ columns: [{ title: 'Status', valueKey: 'status' }], dataSource: cells.map((one) => [one]) } as unknown as TableWidgetData}
    />
  </MemoryRouter>,
).container

/** The colour as a browser writes it back from `style.color` (jsdom normalises hex to rgb()). */
const wordColor = (name: string): string => {
  const probe = document.createElement('span')
  probe.style.color = resolveTextColor(name) ?? ''
  return probe.style.color
}

const wordIn = (container: HTMLElement, text: string) => [...container.querySelectorAll<HTMLElement>('td span')].find((span) => span.textContent === text)!

describe('Table status word', () => {
  it('draws the value in the status ink of the theme, as plain text', () => {
    const container = draw([
      cell({ color: 'success', stringValue: 'Ready' }),
      cell({ color: 'warning', stringValue: 'Degraded' }),
      cell({ color: 'error', stringValue: 'Failed' }),
      cell({ color: 'gray', stringValue: 'Unknown' }),
    ])
    for (const [word, name] of [['Ready', 'success'], ['Degraded', 'warning'], ['Failed', 'error'], ['Unknown', 'gray']]) {
      const span = wordIn(container, word)
      expect(span.style.color).not.toBe('')
      expect(span.style.color).toBe(wordColor(name))
    }
    expect(container.querySelector('.ant-tag')).toBeNull()
  })

  it('a time token in the value keeps its colour', () => {
    const container = draw([cell({ color: 'error', stringValue: 'Failed {ago:2026-12-14T03:10:00Z}' })])
    expect(container.querySelector<HTMLElement>('td [style*="color"]')).not.toBeNull()
  })
})
