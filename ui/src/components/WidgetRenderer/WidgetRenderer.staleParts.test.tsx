// @vitest-environment jsdom
/**
 * A page says once that parts of it may be out of date, however many they are (context/StaleNoteContext): one line above its content
 * with one "Try again" for all of them. The parts are marked by a dot: ONE per card and per page header, whose name lists the parts, and
 * one at a part outside both. A drawer has a line of its own, and the portal's frame, which has none, is said in the page's. Through the real renderer, the real page root and the real Drawer.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageRootProvider } from '../../context/PageRootContext'
import { FrameStaleLine, FrameStaleScope, SilentStaleScope } from '../../context/StaleNoteContext'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import CardModule from '../../widgets/Card'
import Drawer, { closeDrawer, openDrawer } from '../../widgets/Drawer/Drawer'
import FlexModule from '../../widgets/Flex'
import ListModule from '../../widgets/List'
import PageHeaderModule from '../../widgets/PageHeader'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

interface Part { answeredAt: number; items?: string[]; refetch: () => Promise<unknown>; stale: boolean }
const parts = vi.hoisted(() => new Map<string, unknown>()) as Map<string, Part>
const partOf = (name: string): Part => parts.get(name) as Part

/** Everything else is a Paragraph. */
const KIND: Record<string, [string, string]> = { box: ['Flex', 'flexes'], card: ['Card', 'cards'], frameless: ['Card', 'cards'], header: ['PageHeader', 'pageheaders'], tiles: ['Listy', 'listies'] }

const endpointOf = (name: string) => `/call?resource=${KIND[name]?.[1] ?? 'paragraphs'}&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=ns`

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string) => {
    const name = new URLSearchParams(endpoint.slice(endpoint.indexOf('?'))).get('name') ?? ''
    const { answeredAt, items, refetch, stale } = parts.get(name) as Part
    const [kind] = KIND[name] ?? ['Paragraph']
    const widgetData = {
      ...(kind === 'Paragraph' ? { text: `text of ${name}` } : { allowedResources: ['paragraphs'], items: (items ?? []).map((resourceRefId) => ({ resourceRefId })) }),
      ...((kind === 'Card' || kind === 'PageHeader') && name !== 'frameless' ? { title: `Title of ${name}` } : {}),
    }
    if (kind === 'Listy') { Object.assign(widgetData, { dataSource: [{ title: 'Open' }, { title: 'Firing' }, { title: 'Late' }], itemTemplate: { primaryText: '{title}', rowVariant: 'statistic', secondaryText: '1' } }) }
    const data = {
      apiVersion: 'widgets.templates.krateo.io/v1beta1',
      kind,
      metadata: { annotations: {}, creationTimestamp: '', generation: 1, name, namespace: 'ns', resourceVersion: '1', uid: `uid-${name}` },
      spec: { widgetData },
      status: { resourcesRefs: { items: (items ?? []).map((id) => ({ allowed: true, id, path: endpointOf(id), payload: {}, verb: 'GET' })) }, widgetData },
      ...(stale ? { mayBeOld: true } : {}),
    }
    return {
      isFetchingResourcesRefs: false,
      queryResult: { data, dataUpdatedAt: answeredAt, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, isStale: false, refetch },
      serverPagination: undefined,
      timedOut: false,
      widgetId: name,
    }
  },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
registerWidget(CardModule as unknown as WidgetModule<unknown>)
registerWidget(PageHeaderModule as unknown as WidgetModule<unknown>)
registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(ListModule as unknown as WidgetModule<unknown>)

const MARK = 'May be out of date: the text'
const ONE = 'One part shown here may be out of date'
const SOME = 'Some parts shown here may be out of date'
const FRAME = 'The menu or the header may be out of date'
const BOTH = 'Parts shown here, and the menu or the header, may be out of date'

const set = (name: string, stale: boolean, items?: string[]) => {
  const before = parts.get(name)
  parts.set(name, { answeredAt: (before?.answeredAt ?? 0) + 1, items: items ?? before?.items, refetch: before?.refetch ?? vi.fn(() => Promise.resolve()), stale })
}

const Around = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>{children}</WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>
)
const Page = () => <PageRootProvider endpoint={endpointOf('box')}><WidgetRenderer widgetEndpoint={endpointOf('box')} /></PageRootProvider>
const page = () => <Around><Page /></Around>
const lines = () => screen.queryAllByRole('status')
const tryAgain = async (line: HTMLElement) => {
  await act(async () => {
    fireEvent.click(within(line).getByRole('button'))
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))
  vi.stubGlobal('ResizeObserver', class {
    disconnect = vi.fn()
    observe = vi.fn()
    unobserve = vi.fn()
  })
  parts.clear()
  set('box', false, ['a', 'b', 'c'])
  for (const name of ['a', 'b', 'c', 'menu']) { set(name, false) }
})
afterEach(() => {
  act(() => { closeDrawer() })
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a page with parts that may be out of date', () => {
  it('says and marks nothing while every part is fresh', () => {
    render(page())
    expect(screen.getByText('text of a')).not.toBeNull()
    expect(lines()).toHaveLength(0)
    expect(screen.queryByTitle(MARK)).toBeNull()
  })

  it('one part: one line above the content, and a named mark at that part only', () => {
    set('b', true)
    render(page())
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(ONE)
    expect(lines()[0].compareDocumentPosition(screen.getByText('text of a')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const marks = screen.getAllByRole('group', { name: MARK })
    expect(marks).toHaveLength(1)
    expect(marks[0].textContent).toBe('text of b')
  })

  it('many parts: still one line, and Try again reads each of them once and no other', async () => {
    set('a', true)
    set('c', true)
    set('box', true)
    render(page())
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(SOME)
    // The box only arranges the others: it is read again, but has nothing of its own to mark.
    expect(screen.getAllByRole('group', { name: MARK }).map((mark) => mark.textContent)).toEqual(['text of a', 'text of c'])

    await tryAgain(lines()[0])
    for (const name of ['a', 'c', 'box']) { expect(partOf(name).refetch, name).toHaveBeenCalledTimes(1) }
    expect(partOf('b').refetch).not.toHaveBeenCalled()
  })

  it('a widget drawn twice is one part, read once', async () => {
    set('box', false, ['a', 'a'])
    set('a', true)
    render(page())
    expect(lines()[0].textContent).toContain(ONE)
    await tryAgain(lines()[0])
    expect(partOf('a').refetch).toHaveBeenCalledTimes(1)
  })

  it('the line stays until the last part is fresh, and no timer reads anything', () => {
    set('a', true)
    set('b', true)
    const { rerender } = render(page())
    set('a', false)
    set('b', true)
    rerender(page())
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(ONE)
    expect(screen.getAllByTitle(MARK)).toHaveLength(1)

    set('b', false)
    rerender(page())
    expect(lines()).toHaveLength(0)
    expect(screen.queryByTitle(MARK)).toBeNull()
    act(() => { vi.advanceTimersByTime(10 * 60_000) })
    expect(partOf('a').refetch).not.toHaveBeenCalled()
    expect(partOf('b').refetch).not.toHaveBeenCalled()
  })
})

describe('the marks of a card and a page header', () => {
  beforeEach(() => {
    set('box', false, ['header', 'card', 'c'])
    set('header', false, ['a'])
    set('card', false, ['b', 'menu'])
  })
  const marks = () => [...screen.queryAllByRole('img'), ...screen.queryAllByRole('group')].map((mark) => mark.getAttribute('title')).filter(Boolean)

  it('one part in a card: one dot, in the title row, and none at the part', () => {
    set('b', true)
    render(page())
    expect(marks()).toEqual([MARK])
    const mark = screen.getByRole('img', { name: MARK })
    expect(mark.parentElement?.textContent).toBe('Title of card')
    expect(mark.textContent).toBe('')
  })

  it('the card and everything in it: still one dot, whose name lists what it speaks for', () => {
    set('card', true)
    set('b', true)
    set('menu', true)
    render(page())
    expect(marks()).toEqual(['May be out of date: the card itself, the text'])
  })

  it('a card without a title inside a card has no dot of its own: the outer card’s names it and what it holds', () => {
    set('card', false, ['frameless'])
    set('frameless', true, ['b'])
    set('b', true)
    const { rerender } = render(page())
    expect(marks()).toEqual(['May be out of date: the card itself, the text'])
    expect(screen.getByRole('img', { name: /^May be out of date/ }).parentElement?.textContent).toBe('Title of card')

    set('card', true)
    rerender(page())
    expect(marks()).toEqual(['May be out of date: the card itself, the text'])
  })

  it('a part of several cards side by side has a dot in each of them, and its name once; in a card the card’s dot says it', () => {
    const corners = () => [...document.querySelectorAll('[class*="corner"]')].map((corner) => corner.closest('.ant-card')?.textContent)
    set('box', false, ['tiles', 'c'])
    set('tiles', true)
    const { rerender } = render(page())
    expect(corners()).toEqual(['Open1', 'Firing1', 'Late1'])
    const part = screen.getByRole('group', { name: 'May be out of date: the list' })
    expect(part.className).not.toContain('stalePart')
    expect(marks()).toHaveLength(1)

    set('tiles', false)
    rerender(page())
    expect(corners()).toEqual([])
    expect(marks()).toEqual([])

    set('tiles', true)
    set('box', false, ['card'])
    set('card', false, ['tiles'])
    rerender(page())
    expect(corners()).toEqual([])
    expect(marks()).toEqual(['May be out of date: the list'])
  })

  it('the name lists the parts as they stand on the page, also when a lower one was the first to say so', () => {
    set('card', false, ['b', 'tiles'])
    set('b', false)
    set('tiles', true)
    const { rerender } = render(page())
    expect(marks()).toEqual(['May be out of date: the list'])

    set('b', true)
    rerender(page())
    expect(marks()).toEqual(['May be out of date: the text, the list'])

    set('card', true)
    rerender(page())
    expect(marks()).toEqual(['May be out of date: the card itself, the text, the list'])
  })

  it('a header’s button is said by the header’s dot, and a part outside both by its own', () => {
    set('a', true)
    set('c', true)
    render(page())
    expect(marks()).toEqual([MARK, MARK])
    expect(screen.getByRole('img', { name: MARK }).parentElement?.textContent).toBe('Title of header')
    expect(screen.getByRole('group', { name: MARK }).textContent).toBe('text of c')
  })

  it('the dot goes when the last part in the card is fresh', () => {
    set('b', true)
    const { rerender } = render(page())
    expect(marks()).toHaveLength(1)
    set('b', false)
    rerender(page())
    expect(marks()).toHaveLength(0)
  })
})

describe('the portal’s frame', () => {
  const framed = (withPage: boolean) => (
    <Around>
      <FrameStaleScope>
        <nav><WidgetRenderer widgetEndpoint={endpointOf('menu')} /></nav>
        <main><FrameStaleLine />{withPage ? <Page /> : <p>no page</p>}</main>
      </FrameStaleScope>
    </Around>
  )

  it('is said in the page’s own line, with nothing in the menu, and is read again from there', async () => {
    set('menu', true)
    const { rerender } = render(framed(true))
    expect(lines()).toHaveLength(1)
    expect(screen.getByRole('main').contains(lines()[0])).toBe(true)
    expect(lines()[0].textContent).toContain(FRAME)
    expect(screen.getByRole('navigation').textContent).toBe('text of menu')
    expect(screen.queryByTitle(MARK)).toBeNull()

    set('a', true)
    rerender(framed(true))
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(BOTH)

    await tryAgain(lines()[0])
    expect(partOf('menu').refetch).toHaveBeenCalledTimes(1)
    expect(partOf('a').refetch).toHaveBeenCalledTimes(1)

    set('a', false)
    rerender(framed(true))
    expect(lines()[0].textContent).toContain(FRAME)
    set('menu', false)
    rerender(framed(true))
    expect(lines()).toHaveLength(0)
  })

  it('is said at the top of the content where there is no page', async () => {
    set('menu', true)
    render(framed(false))
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(FRAME)
    await tryAgain(lines()[0])
    expect(partOf('menu').refetch).toHaveBeenCalledTimes(1)
  })

  it('a widget that draws nothing (a theme) is not called out of date', () => {
    set('menu', true)
    render(<Around><SilentStaleScope><WidgetRenderer widgetEndpoint={endpointOf('menu')} /></SilentStaleScope></Around>)
    expect(lines()).toHaveLength(0)
    expect(screen.queryByTitle(MARK)).toBeNull()
  })
})

describe('a drawer', () => {
  it('has a line of its own for its own content, and the page’s does not count it', async () => {
    set('a', true)
    set('c', true)
    set('box', false, ['a', 'b'])
    render(<Around><Page /><Drawer /></Around>)
    act(() => { openDrawer({ title: 'Details', widgetEndpoint: endpointOf('c') }) })
    const drawer = screen.getByRole('dialog')
    const inside = within(drawer).getAllByRole('status')
    expect(inside).toHaveLength(1)
    expect(inside[0].textContent).toContain(ONE)
    const outside = lines().filter((line) => !drawer.contains(line))
    expect(outside).toHaveLength(1)
    expect(outside[0].textContent).toContain(ONE)

    await tryAgain(inside[0])
    expect(partOf('c').refetch).toHaveBeenCalledTimes(1)
    expect(partOf('a').refetch).not.toHaveBeenCalled()
  })
})
