// @vitest-environment jsdom
/**
 * A grid's `gutter` spaces its rows as it spaces its columns. antd gives the Row one number as a
 * column gap only and sets a fixed margin under each tile, so rows sat closer than columns.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import { ListView } from './ListView'

const renderGrid = (grid: Record<string, unknown>, bordered = false, rowVariant?: string) => render(
  <MemoryRouter>
    <App>
      <ListView bordered={bordered} grid={grid} itemTemplate={{ primaryText: '{name}', ...(rowVariant ? { rowVariant } : {}) } as never} items={[{ name: 'One' }, { name: 'Two' }]} rowKey='grid-test' />
    </App>
  </MemoryRouter>,
)

describe('ListView — a grid spaces rows by its gutter', () => {
  afterEach(cleanup)

  it('the row gap is the gutter, so rows and columns are as far apart', () => {
    const { container } = renderGrid({ column: 2, gutter: 24 })
    const row = container.querySelector<HTMLElement>('.ant-row')
    expect(row?.style.rowGap).toBe('24px')
  })

  it('a chip list keeps its own spacing: the gutter does not add a row gap to it', () => {
    const { container } = renderGrid({ column: 2, gutter: 24 }, false, 'chip')
    expect(container.querySelector<HTMLElement>('.ant-row')?.style.rowGap).toBeFalsy()
  })

  it('a grid with no gutter keeps antd spacing', () => {
    const { container } = renderGrid({ column: 2 })
    expect(container.querySelector<HTMLElement>('.ant-row')?.style.rowGap).toBeFalsy()
  })
})
