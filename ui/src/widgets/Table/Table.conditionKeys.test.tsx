// @vitest-environment jsdom
/**
 * The pills of a `conditions` cell, whose entries are a JSON string in `stringValue`: an entry's `typeKey` (and
 * `typeParams`) names its text in the catalog, resolved as every other keyed text is. An entry without a key, or with
 * a key the catalog lacks, shows its `type`; a value that is not JSON draws the empty mark.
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

import { i18n, setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'
import { conditionPills } from './tableConditions'

const pills = JSON.stringify([
  { color: 'green', status: 'True', type: 'Ready', typeKey: 'test.cond.ready' },
  { color: 'red', status: 'False', type: 'Synced', typeKey: 'no.such.key' },
  { color: 'gray', status: 'Unknown', type: 'Paused' },
  { color: 'orange', status: 'True', type: 'Waiting', typeKey: 'test.cond.waiting', typeParams: { count: 3 } },
])

const data = (stringValue: string): TableWidgetData => ({
  allowedResources: [],
  columns: [{ title: 'Conditions', valueKey: 'conds' }],
  dataSource: [[{ kind: 'conditions', stringValue, type: 'string', valueKey: 'conds' }]],
  resizableColumns: false,
} as unknown as TableWidgetData)

beforeEach(async () => {
  i18n.addResources('en', 'translation', { 'test.cond.ready': 'Ready (en)', 'test.cond.waiting': '{count, plural, one {# check} other {# checks}} waiting' })
  i18n.addResources('it', 'translation', { 'test.cond.ready': 'Pronto', 'test.cond.waiting': '{count, plural, one {# controllo} other {# controlli}} in attesa' })
  await setLocale('en')
})
afterEach(() => { cleanup() })

const view = (stringValue: string) => render(
  <MemoryRouter><App><Table resourcesRefs={{ items: [] }} uid='cond-keys' widget={{} as never} widgetData={data(stringValue)} /></App></MemoryRouter>,
)

describe('Table conditions: a pill\'s typeKey', () => {
  it('shows the catalog text for a key, with its params, and the type for a pill with no key or an unknown key', () => {
    view(pills)
    expect(screen.getByText('Ready (en)')).toBeTruthy()
    expect(screen.getByText('3 checks waiting')).toBeTruthy()
    expect(screen.getByText('Synced')).toBeTruthy()
    expect(screen.getByText('Paused')).toBeTruthy()
    expect(screen.queryByText('Ready')).toBeNull()
  })

  it('two pills whose texts come out the same are still two tags', () => {
    const same = JSON.stringify([
      { color: 'green', type: 'Ready', typeKey: 'test.cond.ready' },
      { color: 'red', type: 'Other', typeKey: 'test.cond.ready' },
    ])
    const { container } = view(same)
    expect(container.querySelectorAll('.ant-tag').length).toBe(2)
    expect(screen.getAllByText('Ready (en)').length).toBe(2)
  })

  it('in Italian', async () => {
    await setLocale('it')
    view(pills)
    expect(screen.getByText('Pronto')).toBeTruthy()
    expect(screen.getByText('3 controlli in attesa')).toBeTruthy()
    expect(screen.getByText('Synced')).toBeTruthy()
  })

  it('bad JSON, or JSON that is not a list, draws the empty mark and no pill', () => {
    for (const bad of ['{not json', '{"type":"Ready"}', '']) {
      const { container, unmount } = view(bad)
      expect(container.querySelectorAll('.ant-tag').length).toBe(0)
      unmount()
    }
  })

  it('keeps the pill colours as sent', () => {
    expect(conditionPills(pills).map((pill) => pill.color)).toEqual(['green', 'red', 'gray', 'orange'])
  })

  it('leaves the literal `type` in the data that sorting reads (the cell\'s stringValue is not rewritten)', () => {
    const widgetData = data(pills)
    view(pills)
    const cell = widgetData.dataSource?.[0]?.[0] as { stringValue: string } | undefined
    const types = (JSON.parse(cell?.stringValue ?? '[]') as { type: string }[]).map((pill) => pill.type)
    expect(types).toEqual(['Ready', 'Synced', 'Paused', 'Waiting'])
  })
})
