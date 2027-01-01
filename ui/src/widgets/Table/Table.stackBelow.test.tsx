// @vitest-environment jsdom
/**
 * A column with `stackBelow` on a narrow table: while the table is narrower than that many px the column leaves the table and its value
 * is written under the first text column of the row ("<title>: <value>"), so a phone sees every fact in the row without scrolling
 * sideways. Wider, nothing changes. A row with no value in the column writes no line. A column without `stackBelow` is never moved.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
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
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'

const text = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [
  [{ kind: 'tag', stringValue: 'Changed', valueKey: 'change' }, text('what', 'Memory'), text('was', '8 GiB'), text('now', '16 GiB')],
  [{ kind: 'tag', stringValue: 'Added', valueKey: 'change' }, text('what', 'Storage'), text('was', ''), text('now', '100 GiB')],
]
const columns = [
  { title: 'Change', valueKey: 'change' },
  { title: 'What', valueKey: 'what' },
  { stackBelow: 520, title: 'Approved 1.0.0', valueKey: 'was' },
  { stackBelow: 520, title: 'New 1.1.0', valueKey: 'now' },
]

const renderTable = (width: number) => {
  containerWidth = width
  return render(
    <MemoryRouter>
      <App>
        <Table resourcesRefs={{ items: [] }} uid='stack-below' widgetData={{ allowedResources: [], columns, dataSource, fitContent: true } as unknown as TableWidgetData} />
      </App>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

const headers = (container: HTMLElement) => [...container.querySelectorAll('thead th')].map((th) => th.textContent)
const rowText = (container: HTMLElement, at: number) => container.querySelectorAll('tbody tr.ant-table-row')[at].textContent

describe('Table stackBelow', () => {
  it('wide: every column is drawn, no stacked line', () => {
    const { container } = renderTable(900)
    expect(headers(container)).toEqual(['Change', 'What', 'Approved 1.0.0', 'New 1.1.0'])
    expect(container.querySelectorAll('[class*="stackedPart"]')).toHaveLength(0)
  })

  it('narrow: the two columns leave the header and their values sit under the first text column', () => {
    const { container } = renderTable(358)
    expect(headers(container)).toEqual(['Change', 'What'])
    expect(rowText(container, 0)).toContain('MemoryApproved 1.0.0: 8 GiBNew 1.1.0: 16 GiB')
  })

  it('narrow: a row with no value in a column writes no line for it', () => {
    const { container } = renderTable(358)
    expect(rowText(container, 1)).toContain('StorageNew 1.1.0: 100 GiB')
    expect(rowText(container, 1)).not.toContain('Approved 1.0.0')
  })

  it('a width not yet measured stacks nothing', () => {
    const { container } = renderTable(0)
    expect(headers(container)).toEqual(['Change', 'What', 'Approved 1.0.0', 'New 1.1.0'])
  })

  it('a time column writes its time the way its own cell does, stacked or not (never the ISO value)', () => {
    const iso = '2026-12-22T08:00:00Z'
    const timed = [[{ kind: 'tag', stringValue: 'Changed', valueKey: 'change' }, text('what', 'Memory'), { format: 'date', kind: 'jsonSchemaType', stringValue: iso, type: 'string', valueKey: 'at' }]]
    const timedColumns = [{ title: 'Change', valueKey: 'change' }, { title: 'What', valueKey: 'what' }, { stackBelow: 520, title: 'Approved', valueKey: 'at' }]
    const draw = (width: number) => {
      containerWidth = width
      return render(
        <MemoryRouter>
          <App>
            <Table resourcesRefs={{ items: [] }} uid='stack-time' widgetData={{ allowedResources: [], columns: timedColumns, dataSource: timed, fitContent: true } as unknown as TableWidgetData} />
          </App>
        </MemoryRouter>,
      )
    }
    const wide = draw(900)
    const written = wide.container.querySelectorAll('tbody tr.ant-table-row td')[2].textContent ?? ''
    cleanup()
    expect(written).not.toBe('')
    expect(written).not.toContain(iso)
    const narrow = draw(358)
    const line = narrow.container.querySelector('[class*="stackedPart"]')?.textContent ?? ''
    expect(line).toBe(`Approved: ${written}`)
    expect(line).not.toContain('T08:00:00Z')
  })

  it('stacked values flow in one wrapping line; a long value takes its own line', () => {
    const rows = [[{ kind: 'tag', stringValue: 'A', valueKey: 'change' }, text('what', 'Memory'), text('was', '8'), text('now', 'a value long enough to need a line of its own, wrapped'), text('x', '3')]]
    const cols = [{ title: 'Change', valueKey: 'change' }, { title: 'What', valueKey: 'what' }, { stackBelow: 520, title: 'Ready', valueKey: 'was' }, { stackBelow: 520, title: 'Note', valueKey: 'now' }, { stackBelow: 520, title: 'Drifting', valueKey: 'x' }]
    containerWidth = 358
    const { container } = render(
      <MemoryRouter>
        <App>
          <Table resourcesRefs={{ items: [] }} uid='stack-flow' widgetData={{ allowedResources: [], columns: cols, dataSource: rows, fitContent: true } as unknown as TableWidgetData} />
        </App>
      </MemoryRouter>,
    )
    expect(container.querySelectorAll('[class*="stackedParts"]')).toHaveLength(1)
    const parts = [...container.querySelectorAll('[class*="stackedPart"]:not([class*="stackedParts"])')]
    expect(parts.map((part) => part.textContent)).toEqual(['Ready: 8', 'Note: a value long enough to need a line of its own, wrapped', 'Drifting: 3'])
    expect(parts.map((part) => part.className.includes('stackedPartLong'))).toEqual([false, true, false])
  })
  describe('a stacked tag, a link and a sentence are drawn as they are drawn wide', () => {
    const rows = [[text('name', 'orders'), { color: 'red', kind: 'tag', secondaryText: 'Fix what the message names: a failing resource, values the chart refuses, or a missing permission.', stringValue: 'Not ready', valueKey: 'status' }, { href: '/blueprints/shop', kind: 'jsonSchemaType', stringValue: 'shop', type: 'string', valueKey: 'blueprint' }]]
    const cols = [{ title: 'Name', valueKey: 'name' }, { stackBelow: 520, title: 'Status', valueKey: 'status' }, { stackBelow: 520, title: 'Blueprint', valueKey: 'blueprint' }]
    const draw = (width: number) => {
      containerWidth = width
      return render(
        <MemoryRouter>
          <App>
            <Table resourcesRefs={{ items: [] }} uid='stack-kinds' widgetData={{ allowedResources: [], columns: cols, dataSource: rows, fitContent: true } as unknown as TableWidgetData} />
          </App>
        </MemoryRouter>,
      )
    }

    it('narrow: only the first column stays; the status is a tag with its sentence under the name, the blueprint a link', () => {
      const { container } = draw(358)
      expect(headers(container)).toEqual(['Name'])
      const [row] = container.querySelectorAll('tbody tr.ant-table-row')
      expect(row.querySelector('.ant-tag')?.textContent).toBe('Not ready')
      expect(row.textContent).toContain('Status: Not ready')
      expect(row.textContent).toContain('Fix what the message names: a failing resource, values the chart refuses, or a missing permission.')
      expect(row.querySelector('a')?.textContent).toBe('shop')
    })

    it('wide: the same cells in their own columns, nothing stacked', () => {
      const { container } = draw(900)
      expect(headers(container)).toEqual(['Name', 'Status', 'Blueprint'])
      expect(container.querySelectorAll('tbody tr.ant-table-row')[0].querySelectorAll('.ant-tag')).toHaveLength(1)
      expect(container.querySelectorAll('[class*="stackedPart"]')).toHaveLength(0)
    })
  })

  it('a long address stacked under the name may break after its slashes and dots, never inside a word first', () => {
    const address = 'https://registry.example.com/charts/blueprints/storefront.tgz'
    const rows = [[text('name', 'blueprints-eu'), text('address', address)]]
    const cols = [{ title: 'Name', valueKey: 'name' }, { stackBelow: 520, title: 'Address', valueKey: 'address' }]
    containerWidth = 358
    const { container } = render(
      <MemoryRouter>
        <App>
          <Table resourcesRefs={{ items: [] }} uid='stack-address' widgetData={{ allowedResources: [], columns: cols, dataSource: rows, fitContent: true } as unknown as TableWidgetData} />
        </App>
      </MemoryRouter>,
    )
    const part = container.querySelector('[class*="stackedPart"]:not([class*="stackedParts"])')!
    expect(part.textContent).toBe(`Address: ${address}`)
    // A break opportunity follows each slash and dot, and none sits inside a word.
    const pieces = [...part.querySelectorAll('wbr')].map((mark) => mark.previousSibling?.textContent ?? '')
    expect(pieces.length).toBeGreaterThan(3)
    expect(pieces.every((piece) => /[./]$/.test(piece))).toBe(true)
  })

  describe('a stacked value that carries a second text of its own', () => {
    const changed = (now: string, extra: Record<string, unknown> = {}) => ({ kind: 'jsonSchemaType', secondaryColor: 'orange', secondaryText: 'changed', secondaryVariant: 'tag', stringValue: now, type: 'string', valueKey: 'now', ...extra })
    const secondCols = [{ title: 'Setting', valueKey: 'what' }, { stackBelow: 520, title: 'Current', valueKey: 'now' }, { stackBelow: 520, title: 'Default', valueKey: 'was' }]
    const draw = (rows: unknown, width = 358) => {
      containerWidth = width
      return render(
        <MemoryRouter>
          <App>
            <Table resourcesRefs={{ items: [] }} uid='stack-second' widgetData={resolveMessageKeys({ allowedResources: [], columns: secondCols, dataSource: rows, fitContent: true }) as unknown as TableWidgetData} />
          </App>
        </MemoryRouter>,
      )
    }
    const rows = [[text('what', 'region'), changed('eu-south'), text('was', 'eu-west')], [text('what', 'tier'), text('now', 'small'), text('was', 'small')]]

    it('the second text travels with the value: "Current: eu-south" and its tag, drawn as the wide cell draws it', () => {
      const { container } = draw(rows)
      const tags = container.querySelectorAll('tbody tr.ant-table-row')[0].querySelectorAll('.ant-tag')
      expect(tags).toHaveLength(1)
      expect(tags[0].textContent).toBe('changed')
      expect(container.querySelectorAll('tbody tr.ant-table-row')[0].textContent).toContain('Current: eu-southchanged')
      expect(container.querySelectorAll('tbody tr.ant-table-row')[0].textContent).toContain('Default: eu-west')
    })

    it('wide, the same cell is drawn in its own column with the same tag (one drawing)', () => {
      const { container } = draw(rows, 900)
      expect(container.querySelectorAll('tbody tr.ant-table-row')[0].querySelectorAll('.ant-tag')).toHaveLength(1)
      expect(container.querySelectorAll('[class*="stackedPart"]')).toHaveLength(0)
    })

    it('a value without a second text is just its text (no tag)', () => {
      const { container } = draw(rows)
      const [, second] = container.querySelectorAll('tbody tr.ant-table-row')
      expect(second.querySelectorAll('.ant-tag')).toHaveLength(0)
      const parts = [...second.querySelectorAll('[class*="stackedPart"]:not([class*="stackedParts"])')]
      expect(parts.map((part) => `${part.tagName}:${part.textContent}`)).toEqual(['DIV:Current: small', 'DIV:Default: small'])
    })

    it('the second text is the catalog\'s, in the viewer\'s language', async () => {
      i18n.addResources('en', 'translation', { 'test.stack.changed': 'changed' })
      i18n.addResources('it', 'translation', { 'test.stack.changed': 'modificato' })
      await setLocale('it')
      const { container } = draw([[text('what', 'region'), changed('eu-south', { secondaryTextKey: 'test.stack.changed' }), text('was', 'eu-west')]])
      expect(container.querySelector('tbody tr.ant-table-row .ant-tag')?.textContent).toBe('modificato')
      await setLocale('en')
    })
  })
})

describe('a tag stacked on a phone', () => {
  it('wraps its text inside the tag: the stylesheet undoes the one-line cut for a tag in a stacked value only', () => {
    // jsdom does not lay text out, so the rule is read from the stylesheet.
    const css = readFileSync(resolve(__dirname, 'Table.module.css'), 'utf8')
    const stacked = /\.stackedPart \.tagCell \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(stacked).toMatch(/white-space:\s*normal/)
    expect(stacked).toMatch(/overflow-wrap:\s*anywhere/)
    // control: a tag in a column of its own keeps the ellipsis
    expect(/^\.tagCell \{([^}]*)\}/m.exec(css)?.[1]).toMatch(/text-overflow:\s*ellipsis/)
  })
})
