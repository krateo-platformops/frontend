// @vitest-environment jsdom
/**
 * `emptyText` (UX audit #19): a table with no rows said "No rows" and nothing about why or what to
 * do. A CR author can now write that sentence; without one the table is as it was.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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

import { resolveMessageKeys } from '../../i18n/resolveKeys'

import Table from './Table'
import type { TableWidgetData } from './Table'

const renderEmpty = (extra: Record<string, unknown> = {}) => render(
  <MemoryRouter>
    <Table resourcesRefs={{ items: [] }} uid='empty' widgetData={{ columns: [{ title: 'Name', valueKey: 'name' }], dataSource: [], ...extra } as unknown as TableWidgetData} />
  </MemoryRouter>,
)

afterEach(cleanup)

describe('Table emptyText', () => {
  it('shows the author\'s sentence in the shared empty state', () => {
    const { container } = renderEmpty({ emptyText: 'Nothing here yet. Items appear once one is added.' })

    expect(container.querySelector('.ant-empty-description')?.textContent).toBe('Nothing here yet. Items appear once one is added.')
  })

  it('without one, or with an empty one, the table says "No rows" as before', () => {
    expect(renderEmpty().container.querySelector('.ant-empty-description')?.textContent).toBe('No rows')
    cleanup()
    expect(renderEmpty({ emptyText: '' }).container.querySelector('.ant-empty-description')?.textContent).toBe('No rows')
  })

  it('a table with rows does not show it', () => {
    const { container } = renderEmpty({ dataSource: [[{ kind: 'jsonSchemaType', stringValue: 'a', type: 'string', valueKey: 'name' }]], emptyText: 'Nothing here' })

    expect(container.querySelector('.ant-empty')).toBeNull()
  })

  it('is a translatable field: emptyTextKey resolves to emptyText, and an unknown key keeps the literal', () => {
    const resolved = resolveMessageKeys({ emptyText: 'Nothing waiting', emptyTextKey: 'app.no.such.key.at.all' })

    expect(resolved).toEqual({ emptyText: 'Nothing waiting' })
  })
})
