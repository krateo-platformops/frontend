// @vitest-environment jsdom
/**
 * A cell's `secondaryText` is a sentence under the value (a reason under a NotReady tag): it wraps inside its cell and is cut at TWO
 * lines with an ellipsis, in a truncating table and in one that sizes to its content, and the whole text is its title so nothing is
 * lost. jsdom does not lay text out, so the clamp is read from the stylesheet and the title from the DOM.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, render } from '@testing-library/react'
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

import Table from './Table'
import type { TableWidgetData } from './Table'

afterEach(cleanup)

const REASON = 'Fix the error the message names, often in the composition values; the install is retried automatically.'
const data = (fitContent: boolean, cell: Record<string, unknown>) => ({
  columns: [{ title: 'status', valueKey: 'status' }],
  dataSource: [[{ valueKey: 'status', ...cell }]],
  fitContent,
}) as unknown as TableWidgetData

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter><Table resourcesRefs={{ items: [] }} uid='t' widgetData={widgetData} /></MemoryRouter>,
)

describe('the second line of a cell is clamped at two lines', () => {
  const css = readFileSync(resolve(__dirname, 'Table.module.css'), 'utf8')
  const rule = css.split('.lineSecondary {').slice(1).join('.lineSecondary {')

  it('the stylesheet wraps it and cuts it at two lines with an ellipsis', () => {
    expect(rule).toMatch(/-webkit-line-clamp:\s*2/)
    expect(rule).toMatch(/line-clamp:\s*2/)
    expect(rule).toMatch(/display:\s*-webkit-box/)
    expect(rule).toMatch(/white-space:\s*normal/)
  })

  it.each([true, false])('a tag cell carries its whole reason as the title (fitContent %s)', (fitContent) => {
    const { container } = renderTable(data(fitContent, { color: 'red', kind: 'tag', secondaryText: REASON, stringValue: 'NotReady' }))
    expect(container.querySelector('[class*="lineSecondary"]')?.getAttribute('title')).toBe(REASON)
  })

  it.each([true, false])('a string cell carries its whole second line as the title (fitContent %s)', (fitContent) => {
    const { container } = renderTable(data(fitContent, { kind: 'jsonSchemaType', secondaryText: REASON, stringValue: 'checkout', type: 'string' }))
    expect(container.querySelector('[class*="lineSecondary"]')?.getAttribute('title')).toBe(REASON)
  })

  it('a cell with its own tooltip keeps that one, not a second title', () => {
    const { container } = renderTable(data(true, { color: 'red', kind: 'tag', secondaryText: REASON, stringValue: 'NotReady', tooltip: 'Why it is not ready' }))
    expect(container.querySelector('[class*="lineSecondary"]')?.getAttribute('title')).toBeNull()
  })
})
