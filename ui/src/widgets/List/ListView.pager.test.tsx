// @vitest-environment jsdom
/**
 * The List widget's pager keeps its range ("1–8 of 48") on one line and wraps around it when narrow
 * (on a phone the range must not break across two lines). jsdom does no layout, so the rule
 * is read from the stylesheet and the render checks the pager carries the class.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { ListView } from './ListView'

afterEach(() => { cleanup() })

const renderPaged = () => render(
  <MemoryRouter><App>
    <ListView itemTemplate={{ primaryText: '{name}' }} items={Array.from({ length: 80 }, (_, index) => ({ name: `row-${index}` }))} pagination={{ pageSize: 8 }} rowKey='pager' />
  </App></MemoryRouter>,
)

/** A ResizeObserver that reports `width` for whatever it observes, as Chromium would after layout. */
const stubWidth = (width: number) => vi.stubGlobal('ResizeObserver', class {
  constructor(private readonly callback: ResizeObserverCallback) {}
  disconnect() { /* nothing to release */ }
  observe(target: Element) { this.callback([{ contentRect: { width }, target } as ResizeObserverEntry], this) }
  unobserve() { /* nothing to release */ }
})

describe('List pager', () => {
  it('shows fewer page buttons on a narrow list, all of them on a wide one (as Table\'s pager does)', () => {
    stubWidth(390)
    const narrow = renderPaged()
    const narrowPages = narrow.container.querySelectorAll('li.ant-pagination-item').length
    cleanup()
    stubWidth(1000)
    const wide = renderPaged()
    const widePages = wide.container.querySelectorAll('li.ant-pagination-item').length
    expect(narrowPages).toBeLessThan(widePages)
  })

  it('carries the pager class, and its range stays on one line while the pager wraps around it', () => {
    const items = Array.from({ length: 20 }, (_, index) => ({ name: `row-${index}` }))
    const { container } = render(
      <MemoryRouter><App>
        <ListView itemTemplate={{ primaryText: '{name}' }} items={items} pagination={{ pageSize: 8 }} rowKey='pager' />
      </App></MemoryRouter>,
    )
    expect(container.querySelector('ul.ant-pagination')?.className).toMatch(/pager/)
    expect(container.querySelector('.ant-pagination-total-text')?.textContent).toMatch(/of 20/)

    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheet.match(/\.pager\s*\{([^}]*)\}/)?.[1]).toMatch(/flex-wrap:\s*wrap;/)
    expect(sheet.match(/\.pager :global\(\.ant-pagination-total-text\)\s*\{([^}]*)\}/)?.[1]).toMatch(/white-space:\s*nowrap;/)
  })
})
