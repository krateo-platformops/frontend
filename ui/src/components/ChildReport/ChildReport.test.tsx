// @vitest-environment jsdom

/**
 * `hideWhenEmpty` on a container (Flex here; Card and Row take the same path): through the real renderer, RefChild and the real widgets.
 *   - every child empty (hidden, no text, denied)  -> the container is not displayed;
 *   - one child shown                              -> it is displayed;
 *   - a child still loading                        -> displayed with its skeleton: a loading child is never an empty one, and the page is never blank while it loads;
 *   - a child whose read failed                    -> it shows its own line, so the container stays (an unread part never vanishes);
 *   - CONTROL: the same children in a container without `hideWhenEmpty` leave the container as it always was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import CardModule from '../../widgets/Card'
import FlexModule from '../../widgets/Flex'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'
import WidgetRenderer from '../WidgetRenderer'

import { createRegistry, useHideWhenEmpty } from './index'

type Answer = { data?: unknown; error?: unknown; pending?: boolean }
const answers: Record<string, Answer> = vi.hoisted(() => ({}))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string) => {
    const name = new URLSearchParams(endpoint.slice(endpoint.indexOf('?') + 1)).get('name') ?? ''
    const answer = answers[name] ?? {}
    return {
      isFetchingResourcesRefs: false,
      queryResult: { data: answer.data, dataUpdatedAt: 1, error: answer.error ?? null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: !!answer.pending, isPending: !!answer.pending, isStale: false, refetch: () => Promise.resolve() },
      serverPagination: undefined,
      timedOut: false,
      widgetId: 'w',
    }
  },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
registerWidget(CardModule as unknown as WidgetModule<unknown>)

afterEach(() => {
  cleanup()
  Object.keys(answers).forEach((key) => { Reflect.deleteProperty(answers, key) })
})

const API = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, resource: string) => ({ allowed: true, apiVersion: API, id, name: id, namespace: 'ns', path: `/call?resource=${resource}&apiVersion=${encodeURIComponent(API)}&name=${id}&namespace=ns`, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []): Widget => ({
  apiVersion: API,
  kind,
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name, namespace: 'ns', resourceVersion: '1', uid: `uid-${name}` },
  spec: { actions: {}, resourcesRefs: { items: refs }, widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
} as unknown as Widget)

const paragraph = (name: string, text: string) => widget('Paragraph', name, { hideWhenEmpty: true, text })
const flex = (hideWhenEmpty: boolean | undefined, ids: string[]) =>
  widget('Flex', 'box', { hideWhenEmpty, items: ids.map((id) => ({ resourceRefId: id })) }, ids.map((id) => ref(id, 'paragraphs')))

const boxTree = () => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
          <WidgetRenderer widgetEndpoint={`/call?resource=flexes&apiVersion=${encodeURIComponent(API)}&name=box&namespace=ns`} />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>
)
const renderBox = () => render(boxTree())
const frame = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hide-when-empty]')

describe('a container with hideWhenEmpty', () => {
  it('lets only the entries named in hideWhenEmptyDecidedBy decide', () => {
    const box = flex(true, ['a', 'b'])
    answers.box = { data: { ...box, status: { ...(box.status as object), widgetData: { hideWhenEmpty: true, hideWhenEmptyDecidedBy: ['b'], items: [{ resourceRefId: 'a' }, { resourceRefId: 'b' }] } } } }
    answers.a = { data: paragraph('a', 'A heading') }
    answers.b = { data: paragraph('b', '') }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('hidden')
  })

  it('shows no heading while the deciding entry is still loading', () => {
    const box = flex(true, ['a', 'b'])
    answers.box = { data: { ...box, status: { ...(box.status as object), widgetData: { hideWhenEmpty: true, hideWhenEmptyDecidedBy: ['b'], items: [{ resourceRefId: 'a' }, { resourceRefId: 'b' }] } } } }
    answers.a = { data: paragraph('a', 'A heading') }
    answers.b = { pending: true }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('hidden')
  })

  it('is not displayed when every child has nothing to show', () => {
    answers.box = { data: flex(true, ['a', 'b']) }
    answers.a = { data: paragraph('a', '') }
    answers.b = { data: paragraph('b', '   ') }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('hidden')
    expect(frame(container)?.style.display).toBe('none')
  })

  it('is displayed as soon as one child shows something', () => {
    answers.box = { data: flex(true, ['a', 'b']) }
    answers.a = { data: paragraph('a', '') }
    answers.b = { data: paragraph('b', 'Something to read') }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('shown')
    expect(frame(container)?.style.display).toBe('contents')
    expect(container.textContent).toContain('Something to read')
  })

  it('is displayed, with the skeleton of the child, while a child still loads: a loading child is not an empty one', () => {
    answers.box = { data: flex(true, ['a', 'b']) }
    answers.a = { data: paragraph('a', '') }
    answers.b = { pending: true }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('shown')
    expect(frame(container)?.style.display).toBe('contents')
    // MUTATION CHECK: if a loading child counted as empty the frame would be 'hidden' here and the page blank while it loads
    expect(container.querySelector('.ant-skeleton, [class*="skeleton"], [aria-busy="true"]')).not.toBeNull()
  })

  it('is displayed while every child is still loading, and when the store is down (all children failed to read)', () => {
    answers.box = { data: flex(true, ['a', 'b']) }
    answers.a = { pending: true }
    answers.b = { pending: true }
    expect(frame(renderBox().container)?.dataset.hideWhenEmpty).toBe('shown')
    cleanup()
    answers.a = { error: new Error('down') }
    answers.b = { error: new Error('down') }
    expect(frame(renderBox().container)?.dataset.hideWhenEmpty).toBe('shown')
  })

  it('stays when a child failed to read: an unread part says so and never vanishes', () => {
    answers.box = { data: flex(true, ['a', 'b']) }
    answers.a = { data: paragraph('a', '') }
    answers.b = { error: new Error('boom') }
    const { container } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('shown')
  })

  it('CONTROL: the same empty children in a container without hideWhenEmpty leave it as it always was', () => {
    for (const hideWhenEmpty of [undefined, false]) {
      answers.box = { data: flex(hideWhenEmpty, ['a', 'b']) }
      answers.a = { data: paragraph('a', '') }
      answers.b = { data: paragraph('b', '') }
      const { container } = renderBox()
      expect(frame(container)).toBeNull()
      cleanup()
    }
  })
})

describe('a container with hideWhenEmpty and a child without an address', () => {
  const withoutAddress = (id: string) => ({ ...ref(id, 'paragraphs'), path: undefined })
  const boxOf = (...refs: unknown[]) => widget('Flex', 'box', { hideWhenEmpty: true, items: refs.map((entry) => ({ resourceRefId: (entry as { id: string }).id })) }, refs)

  it('stays displayed and says the part cannot be shown: a part that cannot be drawn is never read as empty', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    answers.box = { data: boxOf(ref('a', 'paragraphs'), withoutAddress('b')) }
    answers.a = { data: paragraph('a', '') }
    const { container, getByTestId } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('shown')
    expect(frame(container)?.style.display).toBe('contents')
    expect(getByTestId('part-without-address').textContent).toContain('This part of the page can’t be shown')
    warn.mockRestore()
  })

  it('while a sibling is still loading it does not hide, and when that sibling turns out empty (the other being empty too) it hides once, not before', () => {
    answers.box = { data: boxOf(ref('a', 'paragraphs'), ref('b', 'paragraphs')) }
    answers.a = { data: paragraph('a', '') }
    answers.b = { pending: true }
    const { container, rerender } = renderBox()
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('shown')
    expect(frame(container)?.style.display).toBe('contents')
    answers.b = { data: paragraph('b', '') }
    rerender(boxTree())
    expect(frame(container)?.dataset.hideWhenEmpty).toBe('hidden')
    expect(frame(container)?.style.display).toBe('none')
  })
})

describe('a container that has decided', () => {
  it('keeps its last decision while a child reads again, and does not jump back and forth', () => {
    const { rerender, result } = renderHook(() => useHideWhenEmpty(true, 2))
    const { registry } = result.current
    expect(result.current.verdict).toBe('shown')
    act(() => {
      registry.set('a', 'empty')
      registry.set('b', 'empty')
    })
    expect(result.current.verdict).toBe('empty')
    act(() => { registry.set('b', 'loading') })
    expect(result.current.verdict).toBe('empty')
    act(() => { registry.set('b', 'empty') })
    rerender()
    expect(result.current.verdict).toBe('empty')
    act(() => { registry.set('b', 'shown') })
    expect(result.current.verdict).toBe('shown')
    act(() => { registry.set('b', 'loading') })
    expect(result.current.verdict).toBe('shown')
  })
})

describe('the registry verdict', () => {
  it('is empty with no child expected, loading until every expected child has reported, shown when any is shown', () => {
    const registry = createRegistry()
    expect(registry.verdict(0)).toBe('empty')
    expect(registry.verdict(2)).toBe('loading')
    registry.set('a', 'empty')
    expect(registry.verdict(2)).toBe('loading')
    registry.set('b', 'empty')
    expect(registry.verdict(2)).toBe('empty')
    registry.set('b', 'loading')
    expect(registry.verdict(2)).toBe('loading')
    registry.set('b', 'shown')
    expect(registry.verdict(2)).toBe('shown')
    registry.remove('b')
    expect(registry.verdict(2)).toBe('loading')
  })
})
