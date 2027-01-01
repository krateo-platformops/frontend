// @vitest-environment jsdom
/**
 * Headers that read in full, numbers sized to their content, and alignment from the cell kind.
 *
 * Seen on Portal Builder previews (the demo cluster, fe 1.6.91): a six-column virtual pods table in the
 * ~557px preview pane ellipsized its headers on one line, so the unit was the part cut ("CPU RE…" for
 * "CPU request (m)"); its three number columns took an equal share with the pod and namespace names,
 * which were cut hard; and one table's number columns came out left-aligned.
 *
 * A truncating (fitContent or virtual) table's header now wraps onto two lines. A numeric column gets
 * a fixed width from its widest value and its two-line header, as a tag column does; the text columns
 * share what is left. Numbers right-align and text left-aligns, decided by the cells' kind.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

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
import { columnLayout, headerLineChars, headerWidth, isNumericColumn, isSentence, NUM_GLYPH_EM, SENTENCE_CHARS, squeezeSlack, TAG_GLYPH_EM } from './tableColumnWidths'
import { VIRTUAL_ROW_THRESHOLD } from './tablePagination'

afterEach(cleanup)

type Columns = TableWidgetData['columns']
type Rows = NonNullable<TableWidgetData['dataSource']>

// antd's default tokens, as the jsdom render resolves them, and the 11px header.
const tokens = { cellFontSize: 14, cellPadding: 16, fontSize: 12, headerFontSize: 11, sorterWidth: 16, tagChrome: 16 }

const verdicts = ['Underprovisioned', 'Overprovisioned', 'Right-sized', 'Unknown']

/** The defect's table: a 30-character name, a namespace, three numbers titled with units, a verdict tag. */
const columns: Columns = [
  { title: 'Pod', valueKey: 'pod' },
  { title: 'Namespace', valueKey: 'ns' },
  { title: 'CPU request (m)', valueKey: 'req' },
  { title: 'CPU usage (m)', valueKey: 'use' },
  { title: 'Utilization (%)', valueKey: 'util' },
  { title: 'Verdict', valueKey: 'verdict' },
]

const podRows = (count: number): Rows => Array.from({ length: count }, (_, index) => [
  { kind: 'jsonSchemaType', stringValue: 'portalagents-v1-8-64-ctrl-5746', type: 'string', valueKey: 'pod' },
  { kind: 'jsonSchemaType', stringValue: 'krateo-system', type: 'string', valueKey: 'ns' },
  { kind: 'jsonSchemaType', numberValue: [50, 1000][index % 2], type: 'integer', valueKey: 'req' },
  { decimalValue: ['1241.2', '3875.6'][index % 2], kind: 'jsonSchemaType', type: 'decimal', valueKey: 'use' },
  { decimalValue: ['2482.5', '387.6'][index % 2], kind: 'jsonSchemaType', type: 'decimal', valueKey: 'util' },
  { color: 'red', kind: 'tag', stringValue: verdicts[index % verdicts.length], valueKey: 'verdict' },
]) as unknown as Rows

const header = (title: string) => headerWidth({ title, valueKey: 'x' }, tokens)

describe('headerLineChars', () => {
  it('wraps a title at word boundaries onto two lines, as narrow as that allows', () => {
    expect(headerLineChars('CPU request (m)')).toBe('CPU request'.length)
    expect(headerLineChars('CPU usage (m)')).toBe('CPU usage'.length)
    expect(headerLineChars('Namespace')).toBe('Namespace'.length)
    expect(headerLineChars('What it is for')).toBe('What it'.length)
  })

  it('a header width holds the widest line, the sorter and the cell padding', () => {
    // 11 letters at 11px: 7px each (6.6 on a whole pixel) and 0.88 of letter-spacing.
    expect(header('CPU request (m)')).toBe(Math.ceil(11 * (7 + 0.88) + 16 + 16))
  })
})

describe('isNumericColumn — decided by the cells\' kind', () => {
  const cell = (fields: object) => [[{ kind: 'jsonSchemaType', valueKey: 'v', ...fields }]] as unknown as Rows

  it('integer, number and decimal cells are numeric', () => {
    expect(isNumericColumn(cell({ numberValue: 5, type: 'integer' }), 'v')).toBe(true)
    expect(isNumericColumn(cell({ numberValue: 5.5, type: 'number' }), 'v')).toBe(true)
    expect(isNumericColumn(cell({ decimalValue: '5.5', type: 'decimal' }), 'v')).toBe(true)
  })

  it('a string column of plain numbers is numeric; a placeholder cell does not flip it', () => {
    const rows = [
      [{ kind: 'jsonSchemaType', stringValue: '50', type: 'string', valueKey: 'v' }],
      [{ kind: 'jsonSchemaType', stringValue: 'null', type: 'string', valueKey: 'v' }],
      [{ kind: 'jsonSchemaType', stringValue: '-', type: 'string', valueKey: 'v' }],
    ] as unknown as Rows
    expect(isNumericColumn(rows, 'v')).toBe(true)
  })

  it('a column of cells TYPED as numbers is numeric even when every value is missing (UX audit #48)', () => {
    expect(isNumericColumn(cell({ type: 'number' }), 'v')).toBe(true)
    expect(isNumericColumn(cell({ type: 'decimal' }), 'v')).toBe(true)
  })

  it('names, tags and a column of placeholders only are not numeric', () => {
    expect(isNumericColumn(cell({ stringValue: 'krateo-system', type: 'string' }), 'v')).toBe(false)
    expect(isNumericColumn([[{ kind: 'tag', stringValue: '5', valueKey: 'v' }]] as unknown as Rows, 'v')).toBe(false)
    expect(isNumericColumn(cell({ stringValue: '-', type: 'string' }), 'v')).toBe(false)
  })

  it('a number with words under it is not a column of numbers, whether it is typed or written as a string', () => {
    expect(isNumericColumn(cell({ secondaryText: 'this blueprint', stringValue: '4', type: 'string' }), 'v')).toBe(false)
    expect(isNumericColumn(cell({ numberValue: 4, secondaryText: 'this blueprint', type: 'integer' }), 'v')).toBe(false)
    expect(isNumericColumn(cell({ secondaryText: 'this blueprint', secondaryVariant: 'note', stringValue: '4', type: 'string' }), 'v')).toBe(false)
    // Control: the same number alone.
    expect(isNumericColumn(cell({ stringValue: '4', type: 'string' }), 'v')).toBe(true)
  })

  it.each(['chip', 'inline', 'tag'])('a mark beside the number (%s) leaves the column one of numbers, so it does not jump when a value gets it', (secondaryVariant) => {
    expect(isNumericColumn(cell({ secondaryText: 'changed', secondaryVariant, stringValue: '4', type: 'string' }), 'v')).toBe(true)
    expect(isNumericColumn(cell({ numberValue: 4, secondaryText: 'changed', secondaryVariant, type: 'integer' }), 'v')).toBe(true)
  })
})

describe('columnLayout — numeric and text columns', () => {
  const rows = podRows(4)
  const tag = Math.max(Math.ceil('Underprovisioned'.length * 12 * TAG_GLYPH_EM + 16 + 16), header('Verdict'))
  // Each number column is as wide as its two-line header here: the values are shorter.
  const numbers = [header('CPU request (m)'), header('CPU usage (m)'), header('Utilization (%)')]
  const fixed = numbers.reduce((sum, width) => sum + width, 0) + tag

  it('sizes a numeric column to the wider of its widest value and its two-line header', () => {
    const { numeric, widths } = columnLayout(columns, rows, tokens)

    expect(numeric).toEqual([false, false, true, true, true, false])
    expect(widths).toEqual([undefined, undefined, ...numbers, tag])
  })

  it('a long number sizes its column past its header', () => {
    const wide = podRows(1).map((row) => row.map((cell) => (cell.valueKey === 'req' ? { ...cell, numberValue: 123456789012345 } : cell)))
    const { widths } = columnLayout(columns, wide, tokens)

    expect(widths[2]).toBe(Math.ceil(15 * 14 * NUM_GLYPH_EM + 16))
  })

  it('the text columns share what is left: each its header, the rest by how much more its content asks', () => {
    const containerWidth = 760
    const { widths } = columnLayout(columns, rows, tokens, { containerWidth, virtual: true })
    const [pod, ns] = widths as number[]

    expect(widths.slice(2)).toEqual([...numbers, tag])
    expect(pod + ns + fixed).toBe(containerWidth)
    expect(ns).toBeGreaterThanOrEqual(header('Namespace'))
    // The 30-character pod name asks for more than the namespace, so it gets more of the rest.
    expect(pod).toBeGreaterThan(ns)
  })

  it('a virtual table too narrow for every header squeezes its text columns rather than scroll', () => {
    const containerWidth = fixed + 60
    const { scrollX, widths } = columnLayout(columns, rows, tokens, { containerWidth, virtual: true })

    expect((widths[0] ?? 0) + (widths[1] ?? 0)).toBe(60)
    // Every column sized, and scroll.x their sum: antd lines a virtual table's header and rows up by
    // nothing else (Table.virtualColumns.test.tsx).
    expect(widths.every((width) => typeof width === 'number')).toBe(true)
    expect(scrollX).toBe(containerWidth)
  })

  // TBL-1 (UX audit, 2026-11-25): /agents' token tables overran their card by a few px (measured in
  // Chromium: 478px of floors in 470px) and drew a full-width scrollbar for them.
  it('a fitContent table within squeezeSlack of fitting squeezes its text columns instead of scrolling', () => {
    const floors = header('Pod') + header('Namespace')
    const containerWidth = fixed + floors - squeezeSlack(floors)
    const { scrollX, widths } = columnLayout(columns, rows, tokens, { containerWidth })

    expect((widths[0] ?? 0) + (widths[1] ?? 0)).toBe(floors - squeezeSlack(floors))
    expect(scrollX).toBe(containerWidth)
  })

  it('a fitContent table too narrow for every header keeps their floors and scrolls', () => {
    const containerWidth = fixed + 60
    expect(header('Pod') + header('Namespace') - 60).toBeGreaterThan(squeezeSlack(header('Pod') + header('Namespace')))
    const { scrollX, widths } = columnLayout(columns, rows, tokens, { containerWidth })

    expect(widths.slice(0, 2)).toEqual([undefined, undefined])
    expect(scrollX).toBe(fixed + header('Pod') + header('Namespace'))
  })
})

describe('columnLayout — a text-only fitContent table with fixed px columns', () => {
  // The access-requests Waiting table at 400px: seven text columns, a 200px column and the rowActions
  // column (139px). The two fixed columns filled the 339px container and the text columns drew at 0px.
  const textColumns: Columns = [
    ...['Username', 'Name', 'Email', 'Company', 'Country'].map((title) => ({ title, valueKey: title.toLowerCase() })),
    { title: 'Use case', valueKey: 'useCase', width: 200 },
    { title: 'From', valueKey: 'from' },
    { title: 'Asked', valueKey: 'asked' },
    { title: '', valueKey: 'actions', width: 139 },
  ]
  const textRows: Rows = [textColumns.map(({ valueKey }) => ({ kind: 'jsonSchemaType', stringValue: `value-${valueKey}`, type: 'string', valueKey }))]
  const floors = ['Username', 'Name', 'Email', 'Company', 'Country', 'From', 'Asked'].reduce((sum, title) => sum + header(title), 0)

  it('sets a scroll.x that holds every column at its floor, and leaves none at 0px', () => {
    const { scrollX, widths } = columnLayout(textColumns, textRows, tokens, { containerWidth: 339 })

    expect(scrollX).toBe(200 + 139 + floors)
    expect(scrollX).toBeGreaterThan(339)
    expect(widths.every((width) => width === undefined || width > 0)).toBe(true)
  })

  it('a px width alone, with room to spare, fills the container instead of leaving the table alone', () => {
    const { widths } = columnLayout(textColumns, textRows, tokens, { containerWidth: 1440 })

    const text = widths.filter((_, index) => ![5, 8].includes(index))
    expect(text.every((width) => (width ?? 0) > 0)).toBe(true)
    expect(text.reduce<number>((sum, width) => sum + (width ?? 0), 0)).toBe(1440 - 200 - 139)
  })

  it('a table with no tag, no numeric and no px column is still left exactly as it was', () => {
    const plain: Columns = textColumns.filter((column) => column.width === undefined)
    for (const containerWidth of [0, 1440]) {
      const result = columnLayout(plain, textRows, tokens, { containerWidth })

      expect(result.scrollX).toBeUndefined()
      expect(result.widths).toEqual(plain.map(() => undefined))
    }
  })

  it('...and keeps every header at its floor and scrolls once they cannot fit (UX audit #1)', () => {
    // Left to antd these shared a phone's container equally: nine columns at 33px, each header cut to two letters.
    const plain: Columns = textColumns.filter((column) => column.width === undefined)
    const result = columnLayout(plain, textRows, tokens, { containerWidth: 339 })

    expect(result.scrollX).toBe(floors)
    expect(result.scrollX).toBeGreaterThan(339)
    // Each column gets its own floor: antd would otherwise share scroll.x equally and cut a long label.
    expect(result.widths).toEqual(plain.map((column) => header(column.title)))
  })
})

const renderTable = (widgetData: Partial<TableWidgetData>) => render(
  <div style={{ width: 557 }}>
    <MemoryRouter>
      <Table resourcesRefs={{ items: [] }} uid='t' widgetData={{ columns, ...widgetData } as TableWidgetData} />
    </MemoryRouter>
  </div>,
)

const alignOf = (cell: Element | null | undefined) => (cell as HTMLElement | null)?.style.textAlign ?? ''

describe('Table — headers, widths and alignment', () => {
  it('virtual: headers wrap with their full title, numbers are sized and right-aligned, text left', () => {
    const { container } = renderTable({ dataSource: podRows(VIRTUAL_ROW_THRESHOLD) })

    const titles = [...container.querySelectorAll('.ant-table-thead th [title]')]
    expect(titles.map((title) => title.getAttribute('title'))).toEqual(columns.map((column) => column.title))
    expect(titles.every((title) => title.className.includes('headerWrap'))).toBe(true)
    expect(container.querySelector('.ant-table-thead [class*="headerEllipsis"]')).toBeNull()

    const cols = [...container.querySelectorAll('.ant-table-header col')].map((col) => (col as HTMLElement).style.width)
    expect(cols.slice(2, 5)).toEqual([header('CPU request (m)'), header('CPU usage (m)'), header('Utilization (%)')].map((width) => `${width}px`))

    const row = container.querySelector('.ant-table-tbody .ant-table-row')
    expect([...row?.children ?? []].map(alignOf)).toEqual(['', '', 'right', 'right', 'right', ''])
  })

  it('fitContent: the same headers, widths and alignment', () => {
    const { container } = renderTable({ dataSource: podRows(8), fitContent: true })

    expect(container.querySelectorAll('.ant-table-thead [class*="headerWrap"]')).toHaveLength(columns.length)
    const row = container.querySelector('.ant-table-tbody .ant-table-row')
    expect([...row?.children ?? []].map(alignOf)).toEqual(['', '', 'right', 'right', 'right', ''])
  })

  it('a default (max-content) table keeps its one-line headers and no computed widths, but aligns by kind', () => {
    const { container } = renderTable({ dataSource: podRows(8) })

    expect(container.querySelector('.ant-table-thead [class*="headerWrap"]')).toBeNull()
    expect(container.querySelectorAll('.ant-table-thead [class*="headerEllipsis"]')).toHaveLength(columns.length)
    expect([...container.querySelectorAll('col')].every((col) => !(col as HTMLElement).style.width)).toBe(true)
    const row = container.querySelector('.ant-table-tbody .ant-table-row')
    expect([...row?.children ?? []].map(alignOf)).toEqual(['', '', 'right', 'right', 'right', ''])
  })

  it('a numeric column with a placeholder cell still right-aligns', () => {
    const rows = podRows(8).map((row, index) => row.map((cell) => (cell.valueKey === 'req'
      ? { kind: 'jsonSchemaType' as const, stringValue: index === 3 ? 'null' : '50', type: 'string' as const, valueKey: 'req' }
      : cell)))
    const { container } = renderTable({ dataSource: rows, fitContent: true })

    const row = container.querySelector('.ant-table-tbody .ant-table-row')
    expect(alignOf(row?.children[2])).toBe('right')
  })
})

// TBL-1 (UX audit, 2026-11-25): in a table sized to its content one unwrapped sentence made the table
// several times its container's width (measured in Chromium: 997px in 608; with the wrap, 608 in 608).
describe('a sentence wraps inside its cell', () => {
  const sentence = 'The composition demo-system/spring-summit has remained Synced=False because the apiserver rejected the patch.'
  const evidence = (fitContent?: boolean) => renderTable({
    columns: [{ title: 'Source', valueKey: 'source' }, { title: 'What the model saw', valueKey: 'saw' }],
    dataSource: [[
      { kind: 'jsonSchemaType', stringValue: 'kubernetes', type: 'string', valueKey: 'source' },
      { kind: 'jsonSchemaType', stringValue: sentence, type: 'string', valueKey: 'saw' },
    ]] as unknown as Rows,
    fitContent,
  })
  // The innermost span with this text (a `secondaryText` cell nests its value in a line wrapper of the same text).
  const spanOf = (container: HTMLElement, text: string) => [...container.querySelectorAll('.ant-table-tbody span')].reverse().find((span) => span.textContent === text)

  it('a sentence is text past SENTENCE_CHARS with a space in it; a long name is not', () => {
    expect(isSentence(sentence)).toBe(true)
    expect(isSentence('short text')).toBe(false)
    expect(isSentence('x'.repeat(SENTENCE_CHARS + 20))).toBe(false)
    const css = readFileSync(join(__dirname, 'Table.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = /\.sentence\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toMatch(new RegExp(`max-width:\\s*${SENTENCE_CHARS}ch;`))
    expect(rule).toMatch(/white-space:\s*normal;/)
    expect(rule).toMatch(/display:\s*inline-block;/)
  })

  it('in a max-content table its cell carries the wrapping class, a name\'s does not', () => {
    const { container } = evidence()
    expect(spanOf(container, sentence)?.className).toMatch(/sentence/)
    expect(spanOf(container, 'kubernetes')?.className ?? '').not.toMatch(/sentence/)
  })

  it('a truncating (fitContent) table keeps its one-line ellipsis', () => {
    const { container } = evidence(true)
    expect(spanOf(container, sentence)?.className ?? '').not.toMatch(/sentence/)
  })

  // The interactions with main's cell options (frontend 1.8.117): the wrapping sits on the text spans only.
  const withCell = (extra: Record<string, unknown>, fitContent?: boolean) => renderTable({
    columns: [{ title: 'Source', valueKey: 'source' }, { title: 'What the model saw', valueKey: 'saw' }],
    dataSource: [[
      { kind: 'jsonSchemaType', stringValue: 'kubernetes', type: 'string', valueKey: 'source' },
      { kind: 'jsonSchemaType', stringValue: sentence, type: 'string', valueKey: 'saw', ...extra },
    ]] as unknown as Rows,
    fitContent,
  })

  it('with secondaryText both lines wrap when each is a sentence; a short second line does not', () => {
    const second = 'Reported by the controller after the apiserver rejected the patch, twice in a row.'
    const { container } = withCell({ secondaryText: second })
    expect(spanOf(container, sentence)?.className).toMatch(/sentence/)
    expect(spanOf(container, second)?.className).toMatch(/lineSecondary/)
    expect(spanOf(container, second)?.className).toMatch(/sentence/)
    cleanup()
    const short = withCell({ secondaryText: 'k8s-agent' }).container
    expect(spanOf(short, sentence)?.className).toMatch(/sentence/)
    expect(spanOf(short, 'k8s-agent')?.className).not.toMatch(/sentence/)
  })

  it('with secondaryText a truncating table ellipsizes both lines and titles each', () => {
    const second = 'Reported by the controller after the apiserver rejected the patch, twice in a row.'
    const { container } = withCell({ secondaryText: second }, true)
    expect(spanOf(container, sentence)?.className ?? '').not.toMatch(/sentence/)
    expect(spanOf(container, second)?.className).not.toMatch(/sentence/)
    expect(spanOf(container, second)?.getAttribute('title')).toBe(second)
    expect(container.querySelector('[class*="lineMain"]')?.getAttribute('title')).toBe(sentence)
  })

  it('an indented sentence still wraps, and the indent stays on the td', () => {
    const { container } = withCell({ indent: 2 })
    const span = spanOf(container, sentence)
    expect(span?.className).toMatch(/sentence/)
    expect(span?.closest('td')?.getAttribute('style') ?? '').toMatch(/padding-inline-start/)
  })

  it('a span cell carries no sentence class', () => {
    const { container } = withCell({ kind: 'span', offsetPercent: 5, stringValue: sentence, widthPercent: 10 })
    expect(container.querySelector('[class*="sentence"]')).toBeNull()
  })
})
