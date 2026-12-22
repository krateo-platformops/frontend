// @vitest-environment jsdom
/**
 * A defaulted, URL-bound Select UNDER THE PAGE ROOT must not make the page reload itself.
 *
 * The Select stands for `<queryParam>=<default>` on the page (it registers it as a page default) and every widget except
 * the Select itself then reads with it. The page root is such a widget: if its own read takes the default, registering
 * re-keys the ROOT's query, the renderer shows the loading state for the root, the whole page (the Select with it)
 * unmounts, the Select's cleanup unregisters, the key reverts, the page draws again, the Select registers again: a loop
 * that issues and cancels a read at each turn (Cost showback: the page root is keyed on `month`, and its Select defaults it).
 * Settles = the root is read a bounded number of times and the Select stays drawn.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../../components/WidgetRenderer/WidgetRenderer'
import { PageRootProvider } from '../../context/PageRootContext'
import CardModule from '../Card'
import FlexModule from '../Flex'
import PageHeaderModule from '../PageHeader'
import ParagraphModule from '../Paragraph'
import RowModule from '../Row'
import StatisticModule from '../Statistic'
import { registerWidget } from '../registry'
import type { WidgetModule } from '../widget-module'

import SelectModule from './index'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))

registerWidget(SelectModule as unknown as WidgetModule<unknown>)
registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(CardModule as unknown as WidgetModule<unknown>)
registerWidget(PageHeaderModule as unknown as WidgetModule<unknown>)
registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
registerWidget(RowModule as unknown as WidgetModule<unknown>)
registerWidget(StatisticModule as unknown as WidgetModule<unknown>)

const PAGE = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-showback&namespace=krateo-system'
const FILTERS = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=showback-filters&namespace=krateo-system'
const MONTH = '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=showback-month&namespace=krateo-system'

const pageBody = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name: 'page-showback', namespace: 'krateo-system' },
  status: { resourcesRefs: { items: [{ id: 'filters', path: FILTERS }] }, widgetData: { allowedResources: ['flexes'], items: [{ resourceRefId: 'filters' }], vertical: true } },
}
const filtersBody = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name: 'showback-filters', namespace: 'krateo-system' },
  status: { resourcesRefs: { items: [{ id: 'month', path: MONTH }] }, widgetData: { allowedResources: ['selects'], items: [{ resourceRefId: 'month' }], wrap: true } },
}
const monthBody = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Select',
  metadata: { name: 'showback-month', namespace: 'krateo-system' },
  status: {
    resourcesRefs: { items: [] },
    widgetData: { defaultValue: '2026-12', name: 'month', options: [{ label: 'December 2026', value: '2026-12' }, { label: 'November 2026', value: '2026-11' }], queryParam: 'month' },
  },
}

// A slow, abort-aware fetch, like the browser's: a read that loses its observer is cancelled and never settles.
let answerAfter = 80
const fetchMock = vi.fn((input: string, init?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
  const name = new URL(input).searchParams.get('name')
  const body = name === 'page-showback' ? pageBody : name === 'showback-filters' ? filtersBody : monthBody
  const timer = setTimeout(() => { resolve(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status: 200 })) }, answerAfter)
  init?.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')) })
}))
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup() })

const reads = (name: string) => fetchMock.mock.calls
  .map(([input]) => new URL(input))
  .filter((url) => url.searchParams.get('name') === name)
  .map((url) => JSON.parse(url.searchParams.get('extras') ?? '{}') as Record<string, unknown>)

describe('a defaulted Select inside a container inside the page root', () => {
  // Every widget above the Select (the root, the filters Flex) reads with the default the Select registers; a new key with no answer
  // yet draws their loading state and unmounts the Select. It must settle whatever the speed of the answers: a bounded number of reads
  // and the Select drawn. (Without the fix the page re-keys itself at every turn: the reads grow without bound.)
  it.each([0, 50, 3000])('settles when every answer takes %i ms', async (ms) => {
    answerAfter = ms
    const { container } = render(
      <MemoryRouter initialEntries={['/showback']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint={PAGE}>
            <WidgetRenderer widgetEndpoint={PAGE} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(container.querySelector('.ant-select-content')?.textContent).toBe('December 2026') }, { timeout: ms * 6 + 3000 })
    await new Promise((resolve) => { setTimeout(resolve, ms * 2 + 1500) })
    expect(container.querySelector('.ant-select-content')?.textContent).toBe('December 2026')
    // The root once (it takes no page default), the filters Flex at most twice (once without the default, once with it), the Select once.
    expect(reads('page-showback').length).toBeLessThanOrEqual(1)
    expect(reads('showback-filters').length).toBeLessThanOrEqual(2)
    expect(reads('showback-month').length).toBeLessThanOrEqual(2)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(5)
  }, 40_000)
})

/**
 * THE REAL PAGE. The Cost showback page of a tenant, as the objects it was served from (the page root, its filters Flex with the month Select,
 * the two tiles: a Row of two Cards, each with a Statistic, and the headings), answers after 180 ms. On the platform it ran at 50 requests a
 * second without end (8,248 in 90 s: the log of the session): the root without month, drawn from the browser cache, draws the Select at once, the
 * Select registers month=<default>, the root and the tiles ask with month and draw a skeleton, everything unmounts, the Select takes the default
 * back, the root's old key is cached again, and the next turn is shorter than one answer. Settles = a bounded number of reads and the page drawn.
 * The chart and the table of the page load their code on demand and join later: they are not part of what starts the loop and not drawn here.
 */
const REF = (id: string, resource: string, name: string) => ({ id, path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=tenant-acme` })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: Array<ReturnType<typeof REF>> = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'tenant-acme' },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const REAL: Record<string, unknown> = {
  'page-showback': widget('Flex', 'page-showback', {
    allowedResources: ['pageheaders', 'flexes', 'paragraphs', 'rows'],
    items: [{ resourceRefId: 'header' }, { resourceRefId: 'filters' }, { resourceRefId: 'hm' }, { resourceRefId: 'tiles' }, { resourceRefId: 'hc' }, { resourceRefId: 'hu' }],
    vertical: true,
  }, [REF('header', 'pageheaders', 'showback-header'), REF('filters', 'flexes', 'showback-filters'), REF('hm', 'paragraphs', 'showback-heading-month'),
    REF('tiles', 'rows', 'showback-tiles'), REF('hc', 'paragraphs', 'showback-heading-chart'), REF('hu', 'paragraphs', 'showback-heading-usage')]),
  'showback-header': widget('PageHeader', 'showback-header', { subtitle: 'What each tenant and blueprint used and what it cost, by month.', title: 'Cost showback' }),
  'showback-filters': widget('Flex', 'showback-filters', { allowedResources: ['selects'], gap: 'middle', items: [{ resourceRefId: 'month' }], wrap: true }, [REF('month', 'selects', 'showback-month')]),
  'showback-month': widget('Select', 'showback-month', {
    defaultValue: '2026-12', name: 'month', options: [{ label: 'December 2026', value: '2026-12' }, { label: 'November 2026', value: '2026-11' }], placeholder: 'This month', prefix: 'Month', queryParam: 'month', size: 'middle',
  }),
  'showback-heading-month': widget('Paragraph', 'showback-heading-month', { level: 4, text: 'This month' }),
  'showback-heading-chart': widget('Paragraph', 'showback-heading-chart', { level: 4, text: 'Cost by blueprint per day, USD' }),
  'showback-heading-usage': widget('Paragraph', 'showback-heading-usage', { level: 4, text: 'Usage and cost' }),
  'showback-tiles': widget('Row', 'showback-tiles', { allowedResources: ['cards'], items: [{ resourceRefId: 'ai-cost', size: 12 }, { resourceRefId: 'not-billed', size: 12 }] },
    [REF('ai-cost', 'cards', 'showback-card-ai-cost'), REF('not-billed', 'cards', 'showback-card-not-billed')]),
  'showback-card-ai-cost': widget('Card', 'showback-card-ai-cost', { allowedResources: ['statistics'], items: [{ resourceRefId: 'stat' }] }, [REF('stat', 'statistics', 'showback-ai-cost')]),
  'showback-card-not-billed': widget('Card', 'showback-card-not-billed', { allowedResources: ['statistics'], items: [{ resourceRefId: 'stat' }] }, [REF('stat', 'statistics', 'showback-not-billed')]),
  'showback-ai-cost': widget('Statistic', 'showback-ai-cost', { title: 'AI cost', value: '12.40' }),
  'showback-not-billed': widget('Statistic', 'showback-not-billed', { suffix: 'not billed', title: 'Measured, not billed', value: '3' }),
}
const PAGE_REAL = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-showback&namespace=tenant-acme'

describe('the Cost showback page of a tenant (the objects of the platform), answers after 180 ms', () => {
  it('settles: the page is drawn and the reads are bounded (it was 50 a second without end)', async () => {
    fetchMock.mockImplementation((input: string, init?: RequestInit) => new Promise((resolve, reject) => {
      const body = REAL[new URL(input).searchParams.get('name') ?? '']
      const timer = setTimeout(() => { resolve(new Response(JSON.stringify(body ?? {}), { headers: { 'Content-Type': 'application/json' }, status: body ? 200 : 404 })) }, 180)
      init?.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')) })
    }))
    const { container } = render(
      <MemoryRouter initialEntries={['/showback']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint={PAGE_REAL}>
            <WidgetRenderer widgetEndpoint={PAGE_REAL} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(container.textContent).toContain('Measured, not billed') }, { timeout: 5000 })
    await new Promise((resolve) => { setTimeout(resolve, 5000) })
    expect(container.querySelector('.ant-select-content')?.textContent).toBe('December 2026')
    expect(container.textContent).toContain('AI cost')
    // The twelve widgets of the page are read once, and the ones that stand for the month (not the Select, not the root) a second time with it.
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(30)
    expect(reads('page-showback').length).toBe(1)
  }, 30_000)
})
