// @vitest-environment jsdom
/**
 * The pager on a phone (UX audit #63: /audit at 390px broke "1–8 of 48" across two lines). The range
 * is one piece (the pager class holds it nowrap and lets the pager wrap around it), and a narrow
 * container gets the compact page list.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

let containerWidth = 0
vi.stubGlobal('ResizeObserver', class {
  private readonly callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) { this.callback = callback }
  disconnect = vi.fn()
  observe = (target: Element) => { this.callback([{ contentRect: { width: containerWidth }, target } as unknown as ResizeObserverEntry], this) }
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

const dataSource = Array.from({ length: 60 }, (_, index) => [{ kind: 'jsonSchemaType', stringValue: `row-${index}`, type: 'string', valueKey: 'name' }])

const renderTable = (width: number) => {
  containerWidth = width
  return render(
    <MemoryRouter>
      <Table resourcesRefs={{ items: [] }} uid='pager' widgetData={{ columns: [{ title: 'Name', valueKey: 'name' }], dataSource, pagination: { pageSize: 5 } } as unknown as TableWidgetData} />
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('Table pager', () => {
  it('carries the class that keeps the range whole, with the range in it', () => {
    const { container } = renderTable(900)

    expect(container.querySelector('.ant-pagination')?.className).toMatch(/pager/)
    expect(container.querySelector('.ant-pagination-total-text')?.textContent).toBe('1–5 of 60')
  })

  it('a narrow container gets the compact page list; a roomy one the full list', () => {
    const narrow = renderTable(296)
    const narrowPages = narrow.container.querySelectorAll('.ant-pagination-item').length
    cleanup()
    const roomy = renderTable(900)

    expect(narrowPages).toBeLessThan(roomy.container.querySelectorAll('.ant-pagination-item').length)
  })
})
