// @vitest-environment jsdom
/**
 * A wrapped column's text gets break opportunities where an address reads best: after the "@" of an email, so a narrow column breaks "Jane.Doe@ / example.com", not "Jane.Doe@exam / ple.com". The text itself is unchanged (copy,
 * search, sort and export read the same characters), and a column without `wrap` draws what it drew.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import Table from './Table'
import type { TableWidgetData } from './Table'
import { withBreaks } from './tableWrapBreaks'

afterEach(cleanup)

const cell = (value: string) => [{ kind: 'jsonSchemaType', stringValue: value, type: 'string', valueKey: 'who' }] as unknown as NonNullable<TableWidgetData['dataSource']>[number]

const draw = (value: string, wrap: boolean) => render(
  <MemoryRouter>
    <Table resourcesRefs={{ items: [] }} uid='t' widgetData={{ columns: [{ title: 'Who', valueKey: 'who', wrap }], dataSource: [cell(value)], fitContent: true } as unknown as TableWidgetData} />
  </MemoryRouter>,
).container.querySelector('.ant-table-row td') as HTMLElement

describe('withBreaks', () => {
  it.each([
    ['Jane.Doe@example.com', ['Jane.Doe@', 'example.com']],
    ['a.b@mail.corp.example.org', ['a.b@', 'mail.corp.example.org']],
    ['Jane Doe <jane@example.com>', ['Jane Doe <jane@', 'example.com>']],
    ['a@x.org and b@y.org', ['a@', 'x.org and b@', 'y.org']],
  ])('%s breaks after the @ only', (text, parts) => {
    expect(withBreaks(text)).toEqual(parts)
  })

  it.each([
    ['https://registry.example.com/charts/storefront.tgz', ['https://', 'registry.', 'example.', 'com/', 'charts/', 'storefront.', 'tgz']],
    ['krateo-system/kafka-topic', ['krateo-system/', 'kafka-topic']],
    ['db-2.4.1.tgz', ['db-2.4.1.', 'tgz']],
    ['Jane.Doe@example.com', ['Jane.', 'Doe@', 'example.', 'com']],
  ])('%s breaks after its slashes and dots with paths', (text, parts) => {
    expect(withBreaks(text, true)).toEqual(parts)
  })

  it.each(['Read compositions in every namespace', '1.5', 'v1', 'trailing.', 'a space'])('%s has no break with paths', (text) => {
    expect(withBreaks(text, true)).toEqual([text])
  })

  it.each(['Read compositions in every namespace', '1.5 GB', 'krateo-system/kafka-topic', 'v1.2.3', '@mention', 'trailing@'])('%s has no break added', (text) => {
    expect(withBreaks(text)).toEqual([text])
  })
})

describe('a wrapped cell', () => {
  it('has a break opportunity after the @ only, and the same text', () => {
    const td = draw('Jane.Doe@example.com', true)
    expect(td.textContent).toBe('Jane.Doe@example.com')
    expect(td.querySelectorAll('wbr')).toHaveLength(1)
    expect(td.innerHTML).toContain('Jane.Doe@<wbr>example.com')
  })

  it('without wrap the cell is drawn as before', () => {
    expect(draw('Jane.Doe@example.com', false).querySelectorAll('wbr')).toHaveLength(0)
  })

  it('a sentence with no address is drawn as before', () => {
    expect(draw('Read compositions in every namespace', true).querySelectorAll('wbr')).toHaveLength(0)
  })
})
