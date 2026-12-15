// @vitest-environment jsdom
/**
 * A Table cell's words by catalog key, one per row, so text a RESTAction builds reads in the viewer's language:
 * `stringValueKey` + `stringValueParams`, `labelKey`, and `secondaryTextKey` + `secondaryTextParams`. The literal
 * beside each key is what shows where the catalog has no entry.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'

const data = (): TableWidgetData => ({
  allowedResources: [],
  columns: [{ title: 'State', valueKey: 'state' }],
  dataSource: [
    [{ kind: 'jsonSchemaType', secondaryText: 'Waiting for lead', secondaryTextKey: 'test.cell.waiting', secondaryTextParams: { who: 'a lead' }, stringValue: 'Pending', stringValueKey: 'test.cell.pending', type: 'string', valueKey: 'state' }],
    [{ kind: 'jsonSchemaType', secondaryText: 'Literal second line', secondaryTextKey: 'no.such.key', stringValue: 'Plain', type: 'string', valueKey: 'state' }],
  ],
  resizableColumns: false,
} as unknown as TableWidgetData)

beforeEach(async () => {
  i18n.addResources('en', 'translation', { 'test.cell.pending': 'Pending', 'test.cell.waiting': 'Waiting for {who}' })
  i18n.addResources('it', 'translation', { 'test.cell.pending': 'In attesa', 'test.cell.waiting': 'In attesa di {who}' })
  await setLocale('en')
})
afterEach(() => { cleanup() })

const view = () => render(
  <MemoryRouter><App><Table resourcesRefs={{ items: [] }} uid='cell-keys' widget={{} as never} widgetData={resolveMessageKeys(data())} /></App></MemoryRouter>,
)

describe('Table cell text by key', () => {
  it('writes the value and the second line from the catalog, with the cell\'s params', () => {
    view()
    expect(screen.getByText('Pending')).toBeTruthy()
    expect(screen.getByText('Waiting for a lead')).toBeTruthy()
  })

  it('in Italian', async () => {
    await setLocale('it')
    view()
    expect(screen.getByText('In attesa')).toBeTruthy()
    expect(screen.getByText('In attesa di a lead')).toBeTruthy()
  })

  it('a key the catalog lacks shows the cell\'s own text', () => {
    view()
    expect(screen.getByText('Literal second line')).toBeTruthy()
  })
})
