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
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// By the folder, as the app does: imported by its file, the cycle WidgetRenderer > RefChild > WidgetRenderer leaves RefChild without it.
import WidgetRenderer from '../../components/WidgetRenderer'
import { PageRootProvider } from '../../context/PageRootContext'
import CardModule from '../Card'
import FlexModule from '../Flex'
import PageHeaderModule from '../PageHeader'
import ParagraphModule from '../Paragraph'
import { registerWidget } from '../registry'
import RowModule from '../Row'
import StatisticModule from '../Statistic'
import type { WidgetModule } from '../widget-module'

import SelectModule from './index'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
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
  status: { resourcesRefs: { items: [{ allowed: true, id: 'filters', path: FILTERS, verb: 'GET' }] }, widgetData: { allowedResources: ['flexes'], items: [{ resourceRefId: 'filters' }], vertical: true } },
}
const filtersBody = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name: 'showback-filters', namespace: 'krateo-system' },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'month', path: MONTH, verb: 'GET' }] }, widgetData: { allowedResources: ['selects'], items: [{ resourceRefId: 'month' }], wrap: true } },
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
const answerFrom = (bodies: Record<string, unknown>, after: () => number) => (input: string, init?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
  const body = bodies[new URL(input).searchParams.get('name') ?? '']
  const timer = setTimeout(() => {
    resolve(new Response(JSON.stringify(body ?? {}), { headers: { 'Content-Type': 'application/json' }, status: body ? 200 : 404 }))
  }, after())
  init?.signal?.addEventListener('abort', () => {
    clearTimeout(timer)
    reject(new DOMException('aborted', 'AbortError'))
  })
})
let answerAfter = 80
const fetchMock = vi.fn(answerFrom({ 'page-showback': pageBody, 'showback-filters': filtersBody, 'showback-month': monthBody }, () => answerAfter))
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup() })

/**
 * Answers that wait for the test: each read stays pending until `letGo` releases it. A read that loses its observer is cancelled, as in the
 * browser, and leaves the pending ones.
 */
const heldAnswers = (bodies: Record<string, unknown>) => {
  const pending: Array<() => void> = []
  const held = (input: string, init?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
    const body = bodies[new URL(input).searchParams.get('name') ?? '']
    const answer = () => { resolve(new Response(JSON.stringify(body ?? {}), { headers: { 'Content-Type': 'application/json' }, status: body ? 200 : 404 })) }
    pending.push(answer)
    init?.signal?.addEventListener('abort', () => {
      const at = pending.indexOf(answer)
      if (at >= 0) { pending.splice(at, 1) }
      reject(new DOMException('aborted', 'AbortError'))
    })
  })
  return { fetch: held, pending }
}

/** Lets the held answers go in the given order until the page is drawn and nothing is pending for a few turns in a row (or the rounds run out). */
const letGo = async (held: ReturnType<typeof heldAnswers>, order: 'all together' | 'one by one', drawn: () => boolean) => {
  let quiet = 0
  for (let round = 0; round < 200 && quiet < 5; round += 1) {
    // eslint-disable-next-line no-await-in-loop -- one turn of the page between two releases
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 20) }) })
    if (held.pending.length === 0) {
      quiet = drawn() ? quiet + 1 : 0
    } else {
      quiet = 0
      const released = order === 'one by one' ? held.pending.splice(0, 1) : held.pending.splice(0)
      // eslint-disable-next-line no-await-in-loop -- the release reaches React before the next look
      await act(async () => { released.forEach((answer) => { answer() }) })
    }
  }
}

const reads = (name: string) => fetchMock.mock.calls
  .map(([input]) => new URL(input))
  .filter((url) => url.searchParams.get('name') === name)
  .map((url) => JSON.parse(url.searchParams.get('extras') ?? '{}') as Record<string, unknown>)

describe('a defaulted Select inside a container inside the page root', () => {
  // The widgets above the Select (the root, the filters Flex) must not read with the default the Select registers: a new key with no
  // answer yet would draw their loading state and unmount the Select, which takes the default back, and so on without end. The page
  // settles whatever the speed of the answers: the Select is drawn and every widget is read once.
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
    expect({ filters: reads('showback-filters').length, month: reads('showback-month').length, root: reads('page-showback').length }).toEqual({ filters: 1, month: 1, root: 1 })
  }, 40_000)
})

describe('two defaulted Selects in sibling containers', () => {
  // Each container must leave out the OTHER Select's default too, or the two unmount each other in turn.
  const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-system`
  const flex = (name: string, children: Array<[resource: string, name: string]>) => ({
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Flex',
    metadata: { name, namespace: 'krateo-system' },
    status: {
      resourcesRefs: { items: children.map(([resource, id]) => ({ allowed: true, id, path: call(resource, id), verb: 'GET' })) },
      widgetData: { allowedResources: ['flexes', 'selects'], items: children.map(([, id]) => ({ resourceRefId: id })) },
    },
  })
  const select = (queryParam: string, value: string, label: string) => ({
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Select',
    metadata: { name: queryParam, namespace: 'krateo-system' },
    status: { resourcesRefs: { items: [] }, widgetData: { defaultValue: value, name: queryParam, options: [{ label, value }], queryParam } },
  })
  const bodies = {
    left: flex('left', [['selects', 'month']]),
    month: select('month', '2026-12', 'December 2026'),
    region: select('region', 'eu', 'Europe'),
    right: flex('right', [['selects', 'region']]),
    'two-root': flex('two-root', [['flexes', 'left'], ['flexes', 'right']]),
  }

  // The answers are held by the test and let go by it, never by a timer: whether the machine is quick or busy changes nothing, only the ORDER
  // of the answers does. One by one is the narrowest order (each answer alone, the oldest first); all together is the widest.
  it.each(['one by one', 'all together'] as const)('settles when the answers are let go %s', async (order) => {
    const held = heldAnswers(bodies)
    fetchMock.mockImplementation(held.fetch)
    const { container } = render(
      <MemoryRouter initialEntries={['/two']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint={call('flexes', 'two-root')}>
            <WidgetRenderer widgetEndpoint={call('flexes', 'two-root')} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    const shown = () => [...container.querySelectorAll('.ant-select-content')].map((node) => node.textContent)
    // A loop that never ends keeps an answer pending at every turn, so the rounds run out with the Selects not drawn or the reads past the bound.
    await letGo(held, order, () => shown().length === 2)
    expect(shown()).toEqual(['December 2026', 'Europe'])
    expect(reads('two-root')).toHaveLength(1)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(12)
  }, 30_000)
})

/**
 * THE REAL PAGE. The Cost showback page of a tenant, as the objects it was served from (the page root, its filters Flex with the month Select,
 * the two tiles: a Row of two Cards, each with a Statistic, and the headings), answers after 180 ms. On the platform it ran at 50 requests a
 * second without end (8,248 in 90 s: the log of the session): the root without month, drawn from the browser cache, draws the Select at once, the
 * Select registers month=<default>, the root and the tiles ask with month and draw a skeleton, everything unmounts, the Select takes the default
 * back, the root's old key is cached again, and the next turn is shorter than one answer. Settles = a bounded number of reads and the page drawn.
 * The chart and the table of the page load their code on demand and join later: they are not part of what starts the loop and not drawn here.
 */
const REF = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=tenant-a`, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: Array<ReturnType<typeof REF>> = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'tenant-a' },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const REAL: Record<string, unknown> = {
  'page-showback': widget('Flex', 'page-showback', {
    allowedResources: ['pageheaders', 'flexes', 'paragraphs', 'rows'],
    items: [{ resourceRefId: 'header' }, { resourceRefId: 'filters' }, { resourceRefId: 'hm' }, { resourceRefId: 'tiles' }, { resourceRefId: 'hc' }, { resourceRefId: 'hu' }],
    vertical: true,
  }, [REF('header', 'pageheaders', 'showback-header'), REF('filters', 'flexes', 'showback-filters'), REF('hm', 'paragraphs', 'showback-heading-month'),
    REF('tiles', 'rows', 'showback-tiles'), REF('hc', 'paragraphs', 'showback-heading-chart'), REF('hu', 'paragraphs', 'showback-heading-usage')]),
  'showback-ai-cost': widget('Statistic', 'showback-ai-cost', { title: 'AI cost', value: '12.40' }),
  'showback-card-ai-cost': widget('Card', 'showback-card-ai-cost', { allowedResources: ['statistics'], items: [{ resourceRefId: 'stat' }] }, [REF('stat', 'statistics', 'showback-ai-cost')]),
  'showback-card-not-billed': widget('Card', 'showback-card-not-billed', { allowedResources: ['statistics'], items: [{ resourceRefId: 'stat' }] }, [REF('stat', 'statistics', 'showback-not-billed')]),
  'showback-filters': widget('Flex', 'showback-filters', { allowedResources: ['selects'], gap: 'middle', items: [{ resourceRefId: 'month' }], wrap: true }, [REF('month', 'selects', 'showback-month')]),
  'showback-header': widget('PageHeader', 'showback-header', { subtitle: 'What each tenant and blueprint used and what it cost, by month.', title: 'Cost showback' }),
  'showback-heading-chart': widget('Paragraph', 'showback-heading-chart', { level: 4, text: 'Cost by blueprint per day, USD' }),
  'showback-heading-month': widget('Paragraph', 'showback-heading-month', { level: 4, text: 'This month' }),
  'showback-heading-usage': widget('Paragraph', 'showback-heading-usage', { level: 4, text: 'Usage and cost' }),
  'showback-month': widget('Select', 'showback-month', {
    defaultValue: '2026-12', name: 'month', options: [{ label: 'December 2026', value: '2026-12' }, { label: 'November 2026', value: '2026-11' }], placeholder: 'This month', prefix: 'Month', queryParam: 'month', size: 'middle',
  }),
  'showback-not-billed': widget('Statistic', 'showback-not-billed', { suffix: 'not billed', title: 'Measured, not billed', value: '3' }),
  'showback-tiles': widget('Row', 'showback-tiles', { allowedResources: ['cards'], items: [{ resourceRefId: 'ai-cost', size: 12 }, { resourceRefId: 'not-billed', size: 12 }] },
    [REF('ai-cost', 'cards', 'showback-card-ai-cost'), REF('not-billed', 'cards', 'showback-card-not-billed')]),
}
const PAGE_REAL = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-showback&namespace=tenant-a'

describe('the Cost showback page of a tenant (the objects of the platform), answers after 180 ms', () => {
  it('settles: the page is drawn and the reads are bounded (it was 50 a second without end)', async () => {
    fetchMock.mockImplementation(answerFrom(REAL, () => 180))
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
    // The page root, the filters and the month Select are read once. The others may be read a second time, with the month.
    expect({ filters: reads('showback-filters').length, month: reads('showback-month').length, root: reads('page-showback').length }).toEqual({ filters: 1, month: 1, root: 1 })
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(30)
    // CONTROL: the default does reach the widgets that are not above the Select.
    expect(reads('showback-ai-cost').at(-1)).toMatchObject({ month: '2026-12' })
  }, 30_000)
})
