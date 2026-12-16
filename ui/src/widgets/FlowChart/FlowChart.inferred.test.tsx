// @vitest-environment jsdom
/**
 * `parentRefs[].inferred`: an edge from an inferred parent is drawn dashed, and a legend entry names what the
 * dashed line means. A graph with no inferred edge keeps exactly the options and the DOM it had (FlowChart.test.tsx).
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { graphDouble } from '../../components/DependencyGraph/flowGraphDouble'
import { setLocale } from '../../i18n'

import { toArchitectureGraphData } from './architectureVariant'
import FlowChart, { type FlowChartWidgetData } from './FlowChart'
import { toGraphData } from './utils'

vi.mock('@ant-design/graphs', () => import('../../components/DependencyGraph/flowGraphDouble'))
vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))

beforeEach(() => {
  graphDouble.reset()
  vi.stubGlobal('matchMedia', (media: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), matches: false, media, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
  vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const node = (uid: string, name: string, kind: string, parents: { inferred?: boolean; uid: string }[] = []) => ({ kind, name, namespace: 'demo', parentRefs: parents, uid, version: 'v1' })
const chart = (variant?: 'architecture') => ({
  data: [
    node('svc', 'web', 'Service'),
    node('dep', 'web', 'Deployment', [{ inferred: true, uid: 'svc' }]),
    node('cm', 'config', 'ConfigMap', [{ uid: 'dep' }]),
  ],
  ...(variant ? { variant } : {}),
}) as unknown as FlowChartWidgetData

type Look = { edge: { style: { lineDash: (datum: unknown) => unknown } }; data: { edges: { id?: string; source: string; target: string }[] } }

describe('inferred edges, resource variant', () => {
  it('the edge data carries the flag only where the reference does', () => {
    expect(toGraphData(chart().data).edges).toEqual([
      { data: { inferred: true }, source: 'svc', target: 'dep' },
      { source: 'dep', target: 'cm' },
    ])
  })

  it('draws the inferred edge dashed and the declared one solid, with the legend entry', () => {
    render(<FlowChart resourcesRefs={{ items: [] }} uid='r' widgetData={chart()} />)
    const { data, edge } = graphDouble.last() as unknown as Look
    expect(data.edges.map((each) => edge.style.lineDash(each))).toEqual([[6, 4], 0])
    expect(screen.getByText('inferred reference')).toBeTruthy()
  })

  it('a graph with no inferred edge has no appearance and no legend', () => {
    const plain = { data: chart().data?.map((each) => ({ ...each, parentRefs: each.parentRefs?.map(({ uid }) => ({ uid })) })) } as unknown as FlowChartWidgetData
    render(<FlowChart resourcesRefs={{ items: [] }} uid='r' widgetData={plain} />)
    expect((graphDouble.last() as unknown as { edge: unknown }).edge).toEqual({ style: { router: false }, type: 'cubic-horizontal' })
    expect(screen.queryByText('inferred reference')).toBeNull()
  })

  it('the legend reads in Italian', async () => {
    await setLocale('it')
    render(<FlowChart resourcesRefs={{ items: [] }} uid='r' widgetData={chart()} />)
    expect(screen.getByText('riferimento dedotto')).toBeTruthy()
    await setLocale('en')
  })
})

describe('inferred edges, architecture variant', () => {
  it('an inferred dependency is dashed, a declared one solid; declared once and inferred once is declared', () => {
    const { edges } = toArchitectureGraphData([
      node('a', 'a', 'Service'),
      node('b', 'b', 'Deployment', [{ inferred: true, uid: 'a' }]),
      node('c', 'c', 'ConfigMap', [{ inferred: true, uid: 'a' }, { uid: 'a' }]),
    ])
    expect(edges.map((edge) => [edge.target, edge.data?.inferred === true])).toEqual([['b', true], ['c', false]])
  })

  it('draws the dashed line and the legend in the architecture graph too', () => {
    render(<FlowChart resourcesRefs={{ items: [] }} uid='a' widgetData={chart('architecture')} />)
    const options = graphDouble.last() as unknown as Look | undefined
    if (options) {
      const [inferred, declared] = options.data.edges
      expect(options.edge.style.lineDash(inferred)).toEqual([6, 4])
      expect(options.edge.style.lineDash(declared)).toBe(0)
    }
    expect(screen.getByText('inferred reference')).toBeTruthy()
  })
})
