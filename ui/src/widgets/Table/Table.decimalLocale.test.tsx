// @vitest-environment jsdom
/**
 * A decimal number in a Table, in the page language: a number with decimals takes the viewer's decimal mark in every column, a `decimal`
 * cell's digits (a string, so none is lost) the same, and `numberFormat: grouped` adds the thousands mark. Whole numbers in an unset
 * column stay as sent (a port, a year).
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'
import { decimalText, groupedIf } from './tableNumberFormat'

afterEach(async () => {
  cleanup()
  await setLocale('en')
})

describe('groupedIf and decimalText', () => {
  it('a number with decimals takes the locale\'s decimal mark, grouped or not', () => {
    expect(groupedIf(undefined, 1.5, 'it')).toBe('1,5')
    expect(groupedIf(undefined, 1.5, 'en')).toBe('1.5')
    expect(groupedIf('grouped', 1234.5, 'it')).toBe('1.234,5')
  })

  it('a whole number in an unset column stays a number as sent', () => {
    expect(groupedIf(undefined, 8080, 'it')).toBe(8080)
  })

  it.each([
    ['en', undefined, '1234.5678', '1234.5678'],
    ['it', undefined, '1234.5678', '1234,5678'],
    ['it', 'grouped', '1234567.25', '1.234.567,25'],
    ['en', 'grouped', '-1234567.25', '-1,234,567.25'],
    ['it', undefined, '42', '42'],
    ['it', undefined, '0.000012345678901234', '0,000012345678901234'],
    ['it', undefined, '12 ms', '12 ms'],
    ['it', undefined, '1.2.3', '1.2.3'],
  ] as const)('%s %s decimalText(%s) = %s', (locale, format, text, expected) => {
    expect(decimalText(format, text, locale)).toBe(expected)
  })
})

describe('Table cells', () => {
  const cells = (container: HTMLElement) => Array.from(container.querySelectorAll('tbody tr.ant-table-row td')).map((cell) => cell.textContent)
  const make = (): TableWidgetData => ({
    columns: [{ title: 'Ratio', valueKey: 'ratio' }, { title: 'Exact', valueKey: 'exact' }],
    dataSource: [[
      { kind: 'jsonSchemaType', numberValue: 99.5, type: 'number', valueKey: 'ratio' },
      { decimalValue: '0.1234567', kind: 'jsonSchemaType', type: 'decimal', valueKey: 'exact' },
    ]],
    resizableColumns: false,
  } as unknown as TableWidgetData)

  it.each([['en', ['99.5', '0.1234567']], ['it', ['99,5', '0,1234567']]] as const)('%s: %j', async (locale, expected) => {
    await setLocale(locale)
    const { container } = render(<MemoryRouter><App><Table resourcesRefs={{ items: [] }} uid='d' widget={{} as never} widgetData={make()} /></App></MemoryRouter>)
    expect(cells(container)).toEqual(expected)
  })
})
