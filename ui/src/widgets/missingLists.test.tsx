// @vitest-environment jsdom
/**
 * A widget must not crash when a CR reaches it without the list its schema marks required (a chart can
 * omit it, and the apiserver may admit it): the missing list is an empty one, and the widget renders.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import type { ComponentType } from 'react'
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
vi.mock('../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('../components/RefChild', () => ({ default: () => <span />, refChildState: () => 'ok' }))
vi.mock('../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data, getFilters: () => [], setFilters: vi.fn() }),
}))

import Card from './Card/Card'
import Checkbox from './Checkbox/Checkbox'
import Col from './Col/Col'
import Collapse from './Collapse/Collapse'
import Descriptions from './Descriptions/Descriptions'
import Filters from './Filters/Filters'
import Flex from './Flex/Flex'
import Radio from './Radio/Radio'
import Segmented from './Segmented/Segmented'
import Select from './Select/Select'
import Splitter from './Splitter/Splitter'
import Steps from './Steps/Steps'
import Table from './Table/Table'
import Tabs from './Tabs/Tabs'
import Timeline from './Timeline/Timeline'
import Tree from './Tree/Tree'

afterEach(() => { cleanup() })

const cases: [string, ComponentType<never>, Record<string, unknown>][] = [
  ['Card', Card, {}],
  ['Checkbox', Checkbox, { name: 'n' }],
  ['Col', Col, { allowedResources: [] }],
  ['Collapse', Collapse, {}],
  ['Descriptions', Descriptions, {}],
  ['Filters', Filters, { prefix: 'f' }],
  ['Flex', Flex, { allowedResources: [] }],
  ['Radio', Radio, { name: 'n' }],
  ['Segmented', Segmented, { queryParam: 'q' }],
  ['Select', Select, { name: 'n' }],
  ['Splitter', Splitter, { allowedResources: [] }],
  ['Steps', Steps, {}],
  ['Table', Table, { allowedResources: [] }],
  ['Tabs', Tabs, { allowedResources: [] }],
  ['Timeline', Timeline, {}],
  ['Tree', Tree, {}],
]

describe('a widget without its required list', () => {
  it.each(cases)('%s renders', (_name, Widget, widgetData) => {
    const Any = Widget as ComponentType<Record<string, unknown>>
    expect(() => render(
      <MemoryRouter>
        <App>
          <Any resourcesRefs={{ items: [] }} uid='u' widget={{}} widgetData={widgetData} />
        </App>
      </MemoryRouter>,
    )).not.toThrow()
  })
})
