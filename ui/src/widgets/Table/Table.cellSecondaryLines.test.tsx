// @vitest-environment jsdom
/**
 * A string cell's `secondaryLines` (+ `secondaryLinesMax`): a few short muted lines under the cell's text, each `{ text, textKey?, textParams? }`.
 * Drawn in order after `secondaryText`; more than the max cut with one "+n" line whose title lists the hidden texts; each line carries its full
 * text as its title; no entries draw nothing; at most 5 are read. On a phone, where a `stackBelow` column moves under the cell, the lines come LAST
 * (the cell's text, the stacked parts, the lines) and wrap instead of being cut.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let containerWidth = 900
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
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'

beforeEach(async () => {
  i18n.addResources('en', 'translation', { 'test.lines.owner': 'Owner: {who}' })
  i18n.addResources('it', 'translation', { 'test.lines.owner': 'Responsabile: {who}' })
  await setLocale('en')
  containerWidth = 900
})
afterEach(cleanup)

const name = (extra: Record<string, unknown>) => ({ kind: 'jsonSchemaType', stringValue: 'payments', type: 'string', valueKey: 'name', ...extra })
const lines = (...texts: string[]) => texts.map((text) => ({ text }))

const draw = (cell: Record<string, unknown>, extraColumns: Record<string, unknown>[] = [], extraCells: Record<string, unknown>[] = []) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='lines'
        widgetData={resolveMessageKeys({ allowedResources: [], columns: [{ title: 'Name', valueKey: 'name' }, ...extraColumns], dataSource: [[name(cell), ...extraCells]], fitContent: true }) as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)
const drawn = (container: HTMLElement) => [...container.querySelectorAll('[class*="lineOne"]')]

describe('secondaryLines', () => {
  it('draws each entry as one muted line, in order, each with its full text as title', () => {
    const { container } = draw({ secondaryLines: lines('team: payments', 'env: prod') })
    expect(drawn(container).map((line) => line.textContent)).toEqual(['team: payments', 'env: prod'])
    expect(drawn(container).map((line) => line.getAttribute('title'))).toEqual(['team: payments', 'env: prod'])
  })

  it('comes after `secondaryText`, which stays as it is', () => {
    const { container } = draw({ secondaryLines: lines('team: payments'), secondaryText: 'a note' })
    const cell = container.querySelector('tbody td') as HTMLElement
    expect(cell.textContent).toBe('paymentsa noteteam: payments')
    expect(container.querySelector('[class*="lineSecondary"]')?.textContent).toBe('a note')
  })

  it('no entries, or none given: nothing is drawn, the cell is as before', () => {
    const { container } = draw({ secondaryLines: [] })
    expect(drawn(container)).toHaveLength(0)
    const plain = draw({})
    expect(plain.container.querySelector('tbody td')?.innerHTML).toBe(container.querySelector('tbody td')?.innerHTML)
  })

  it('secondaryLinesMax cuts, and one "+n" line follows, its title listing the hidden texts one per line', () => {
    const { container } = draw({ secondaryLines: lines('a: 1', 'b: 2', 'c: 3', 'd: 4'), secondaryLinesMax: 2 })
    expect(drawn(container).map((line) => line.textContent)).toEqual(['a: 1', 'b: 2', '+2'])
    expect(drawn(container)[2].getAttribute('title')).toBe('c: 3\nd: 4')
  })

  it('a max that covers every entry adds no "+n"', () => {
    const { container } = draw({ secondaryLines: lines('a: 1', 'b: 2'), secondaryLinesMax: 5 })
    expect(drawn(container).map((line) => line.textContent)).toEqual(['a: 1', 'b: 2'])
  })

  it('reads at most 5 entries, and a max above 5 is 5', () => {
    const { container } = draw({ secondaryLines: lines('1', '2', '3', '4', '5', '6', '7'), secondaryLinesMax: 9 })
    expect(drawn(container).map((line) => line.textContent)).toEqual(['1', '2', '3', '4', '5'])
  })

  it('writes an entry from the catalog with its params, EN then IT; the literal shows where the catalog lacks the key', async () => {
    const cell = { secondaryLines: [{ text: 'Owner: ana', textKey: 'test.lines.owner', textParams: { who: 'ana' } }, { text: 'Literal', textKey: 'no.such.key' }] }
    const { container } = draw(cell)
    expect(drawn(container).map((line) => line.textContent)).toEqual(['Owner: ana', 'Literal'])
    cleanup()
    await setLocale('it')
    const italian = draw(cell)
    expect(drawn(italian.container).map((line) => line.textContent)).toEqual(['Responsabile: ana', 'Literal'])
  })

  it('an entry that is empty is not drawn', () => {
    const { container } = draw({ secondaryLines: lines('a: 1', '', '   ') })
    expect(drawn(container).map((line) => line.textContent)).toEqual(['a: 1'])
  })
})

describe('secondaryLines on a narrow table', () => {
  const columns = [{ stackBelow: 520, title: 'Status', valueKey: 'status' }]
  const cells = [{ kind: 'jsonSchemaType', stringValue: 'Ready', type: 'string', valueKey: 'status' }]

  it('narrow: the cell\'s text, then the stacked part, then the lines (the lines are the least important)', () => {
    containerWidth = 358
    const { container } = draw({ secondaryLines: lines('team: payments-platform-eu-west') }, columns, cells)
    const cell = container.querySelector('tbody td') as HTMLElement
    expect(cell.querySelector('[class*="stackedPart"]')).toBeTruthy()
    // The lines are the last thing drawn visually: CSS `order` on the host's flex column (the browser check is e2e/tableSecondaryLines.spec.ts).
    expect(cell.querySelector('[class*="stackedCell"] [class*="linesBlock"]')).toBeTruthy()
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Table.module.css'), 'utf8')
    expect(css).toMatch(/\.stackedCell > \.withLines \{\s*display: contents;/)
    expect(css).toMatch(/\.stackedCell \.linesBlock \{[^}]*order: 2;/)
    expect(css).toMatch(/\.stackedCell > \.stackedParts \{[^}]*order: 1;/)
  })

  it('wide: the same cell, nothing stacked, the lines under the text', () => {
    const { container } = draw({ secondaryLines: lines('team: payments') }, columns, cells)
    expect(container.querySelectorAll('[class*="stackedPart"]')).toHaveLength(0)
    expect(drawn(container).map((line) => line.textContent)).toEqual(['team: payments'])
  })
})
