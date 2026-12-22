// @vitest-environment jsdom
/**
 * renderedChildRefIds must name exactly what each container MOUNTS on first render: no more (a read
 * nobody needed), no less (a child left to fetch on mount, the wait the prefetch removes). Each case
 * mounts the real widget with children it draws and children it does not (closed panels, inactive
 * tabs, the second page of a table), records every child it mounts through RefChild or
 * WidgetRenderer, and compares that with the declaration.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import type { ComponentType } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'
import type { ResourcesRefs } from '../../types/Widget'
import Card from '../../widgets/Card/Card'
import Col from '../../widgets/Col/Col'
import Collapse from '../../widgets/Collapse/Collapse'
import Flex from '../../widgets/Flex/Flex'
import Layout from '../../widgets/Layout/Layout'
import Row from '../../widgets/Row/Row'
import Table from '../../widgets/Table/Table'
import Tabs from '../../widgets/Tabs/Tabs'
import Timeline from '../../widgets/Timeline/Timeline'
import { ShellSlotsProvider, useHeaderContextEndpoint } from '../Shell/ShellSlots'
import WidgetRenderer from '../WidgetRenderer'

import { optionalChildRefIds, renderedChildRefIds } from './renderedChildren'

const mounted: string[] = []
const idOf = (endpoint: string) => new URL(endpoint, 'http://x').searchParams.get('name') ?? endpoint

vi.mock('../WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => { mounted.push(idOf(widgetEndpoint)); return null },
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
// Table reads its rows through the filters context; unfiltered here, as in Table's own tests.
vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

afterEach(() => {
  cleanup()
  mounted.length = 0
  window.history.replaceState(null, '', '/')
})

const refsFor = (ids: string[]): ResourcesRefs => ({
  items: ids.map((id) => ({ allowed: true, id, path: `/call?resource=x&name=${id}`, payload: {}, verb: 'GET' as const })),
})

type AnyWidget = ComponentType<Record<string, unknown>>

// The shell's header chrome: the Layout hands it the `headerContext` endpoint and it mounts the widget.
const HeaderContextStandIn = () => {
  const endpoint = useHeaderContextEndpoint()
  return endpoint ? <WidgetRenderer widgetEndpoint={endpoint} /> : null
}

const mount = (Widget: AnyWidget, widgetData: Record<string, unknown>, ids: string[]) => {
  render(
    <MemoryRouter>
      <App>
        <ShellSlotsProvider value={{ content: null, header: <HeaderContextStandIn /> }}>
          <Widget resourcesRefs={refsFor(ids)} uid='w1' widget={{}} widgetData={widgetData} />
        </ShellSlotsProvider>
      </App>
    </MemoryRouter>,
  )
  return [...new Set(mounted)].sort()
}

const declared = (kind: string, widgetData: Record<string, unknown>) =>
  renderedChildRefIds(kind, widgetData, new URLSearchParams(window.location.search)).sort()

const child = (resourceRefId: string) => ({ resourceRefId })
const widgetCell = (id: string) => [{ kind: 'widget', resourceRefId: id, valueKey: 'w' }]

const CASES: Array<{ kind: string; Widget: AnyWidget; data: Record<string, unknown>; ids: string[]; search?: string; want: string[] }> = [
  { Widget: Flex as unknown as AnyWidget, data: { items: [child('a'), child('b')] }, ids: ['a', 'b'], kind: 'Flex', want: ['a', 'b'] },
  { Widget: Col as unknown as AnyWidget, data: { items: [child('a'), child('b')] }, ids: ['a', 'b'], kind: 'Col', want: ['a', 'b'] },
  { Widget: Row as unknown as AnyWidget, data: { items: [child('a'), child('b')] }, ids: ['a', 'b'], kind: 'Row', want: ['a', 'b'] },
  { Widget: Card as unknown as AnyWidget, data: { cover: 'cov', extraRefId: 'ext', footer: [child('foot')], items: [child('a'), child('b')] }, ids: ['a', 'b', 'cov', 'ext', 'foot'], kind: 'Card', want: ['a', 'b', 'cov', 'ext', 'foot'] },
  { Widget: Collapse as unknown as AnyWidget, data: { items: [{ key: 'open', label: 'Open', resourceRefId: 'shown', status: 'warn' }, { key: 'shut', label: 'Shut', resourceRefId: 'folded' }] }, ids: ['folded', 'shown'], kind: 'Collapse', want: ['shown'] },
  { Widget: Tabs as unknown as AnyWidget, data: { items: [{ label: 'One', resourceRefId: 'first' }, { label: 'Two', resourceRefId: 'second' }] }, ids: ['first', 'second'], kind: 'Tabs', want: ['first'] },
  { Widget: Tabs as unknown as AnyWidget, data: { items: [{ label: 'One', resourceRefId: 'first' }, { label: 'Two', resourceRefId: 'second' }] }, ids: ['first', 'second'], kind: 'Tabs', search: '?tab=two', want: ['second'] },
  { Widget: Table as unknown as AnyWidget, data: { allowedResources: [], columns: [{ title: 'W', valueKey: 'w' }], dataSource: [widgetCell('r1'), widgetCell('r2'), widgetCell('r3')], pagination: { pageSize: 2 } }, ids: ['r1', 'r2', 'r3'], kind: 'Table', want: ['r1', 'r2'] },
  { Widget: Timeline as unknown as AnyWidget, data: { items: [{ content: 'One' }, { content: 'Two', resourceRefId: 'a' }, { content: 'Three', resourceRefId: 'b' }] }, ids: ['a', 'b'], kind: 'Timeline', want: ['a', 'b'] },
  { Widget: Layout as unknown as AnyWidget, data: { content: 'body', hasSider: true, header: 'top', sider: { header: 'logo', resourceRefId: 'nav', width: 236 } }, ids: ['body', 'logo', 'nav', 'top'], kind: 'Layout', want: ['body', 'logo', 'nav', 'top'] },
  { Widget: Layout as unknown as AnyWidget, data: { content: 'body', hasSider: false, headerContext: 'ctx' }, ids: ['body', 'ctx'], kind: 'Layout', want: ['body', 'ctx'] },
  { Widget: Layout as unknown as AnyWidget, data: { content: 'body', effects: ['theme', 'other-effect'], hasSider: false }, ids: ['body', 'other-effect', 'theme'], kind: 'Layout', want: ['body', 'other-effect', 'theme'] },
]

describe('renderedChildRefIds names exactly what each container mounts on first render', () => {
  for (const { Widget, data, ids, kind, search, want } of CASES) {
    it(`${kind}${search ? ` (${search})` : ''}: mounts ${want.join(', ')}`, () => {
      setViewportWidth(1440)
      if (search) { window.history.replaceState(null, '', `/${search}`) }
      const got = mount(Widget, data, ids)
      expect(got, 'what the widget mounted').toEqual(want)
      expect(declared(kind, data), 'what it declares').toEqual(got)
    })
  }

  it('a widget whose data says hidden: true draws no child, whatever it would draw otherwise (a Card\'s items, cover and extra)', () => {
    const data = { cover: 'c', extraRefId: 'x', footer: [{ resourceRefId: 'f' }], items: [{ resourceRefId: 'a' }] }
    expect(renderedChildRefIds('Card', data, new URLSearchParams())).toEqual(['c', 'x', 'a', 'f'])
    expect(renderedChildRefIds('Card', { ...data, hidden: true }, new URLSearchParams())).toEqual([])
    expect(renderedChildRefIds('Card', { ...data, hidden: false }, new URLSearchParams())).toEqual(['c', 'x', 'a', 'f'])
  })

  it('any other kind declares nothing: a Menu\'s items name pages, not children', () => {
    expect(renderedChildRefIds('Menu', { items: [child('page')] }, new URLSearchParams())).toEqual([])
  })

  it('a virtual Table declares nothing: it draws only the rows in view', () => {
    const rows = Array.from({ length: 400 }, (_, index) => widgetCell(`r${index}`))
    expect(renderedChildRefIds('Table', { dataSource: rows }, new URLSearchParams())).toEqual([])
  })
})

describe('optionalChildRefIds', () => {
  it('names a Layout\'s effects, which may not exist', () => {
    expect(optionalChildRefIds('Layout', { content: 'body', effects: ['theme'] })).toEqual(['theme'])
  })

  it('CONTROL: names nothing for any other kind, or for a Layout with no effects', () => {
    expect(optionalChildRefIds('Flex', { effects: ['theme'], items: [{ resourceRefId: 'a' }] })).toEqual([])
    expect(optionalChildRefIds('Layout', { content: 'body' })).toEqual([])
  })
})
