// @vitest-environment jsdom

/**
 * A widget's `publicSource` through the REAL renderer and catalogs: the source's fields fill the text params
 * ("This link works for 24 hours" / "Questo link vale 24 ore"), a failed source hides the sentence, and
 * `visibleWhenSource` hides a widget until the source says it is on.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n/i18n'
import { setLocale } from '../../i18n/locale'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: { data: state.data, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, isStale: false, refetch: () => Promise.resolve() },
    serverPagination: undefined,
    timedOut: false,
    widgetId: 'w',
  }),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.link.ttl': 'This link works for {hours, plural, one {# hour} other {# hours}}.' }, true, true)
  i18n.addResourceBundle('it', 'translation', { 'test.link.ttl': 'Questo link vale {hours, plural, one {# ora} other {# ore}}.' }, true, true)
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await setLocale('en')
})

const widget = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Paragraph',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'p', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const SOURCE = { path: '/request-access/api/v1/config' }

const renderIt = (answer: () => Promise<Response>) => {
  vi.stubGlobal('fetch', vi.fn(answer))
  const transport = createAnonymousTransport({ postAllowlist: ['/request-access/api/v1/'] })
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WidgetTransportProvider value={transport}>
          <WidgetRenderer widgetEndpoint='/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=p&namespace=ns' />
        </WidgetTransportProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const ok = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const ttl = { publicSource: SOURCE, text: 'This link works for 24 hours.', textKey: 'test.link.ttl', textParams: { hours: '{source:confirmationTtlSeconds|hours}' } }

describe('publicSource in the renderer', () => {
  it('fills the sentence from the source, EN then IT', async () => {
    state.data = widget(ttl)
    renderIt(ok({ confirmationTtlSeconds: 86_400 }))
    expect(await screen.findByText('This link works for 24 hours.')).toBeTruthy()
    cleanup()
    await setLocale('it')
    renderIt(ok({ confirmationTtlSeconds: 86_400 }))
    expect(await screen.findByText('Questo link vale 24 ore.')).toBeTruthy()
  })

  it('a 404 source hides the sentence: the literal is not shown as a guess', async () => {
    state.data = widget({ ...ttl, title: undefined })
    const { container } = renderIt(() => Promise.resolve(new Response('', { status: 404 })))
    await waitFor(() => { expect(vi.mocked(fetch)).toHaveBeenCalled() })
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(container.textContent).not.toContain('24 hours')
  })

  it('visibleWhenSource hides the widget until the source says it is on', async () => {
    state.data = widget({ publicSource: SOURCE, text: 'Resend the link', visibleWhenSource: { equals: true, field: 'resendEnabled' } })
    const off = renderIt(ok({ resendEnabled: false }))
    await waitFor(() => { expect(vi.mocked(fetch)).toHaveBeenCalled() })
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(off.container.textContent).not.toContain('Resend')
    cleanup()
    renderIt(ok({ resendEnabled: true }))
    expect(await screen.findByText('Resend the link')).toBeTruthy()
  })

  it('a path off the allowlist sends nothing and hides', async () => {
    state.data = widget({ publicSource: { path: '/call?x=1' }, text: 'Resend', visibleWhenSource: { equals: true, field: 'resendEnabled' } })
    const { container } = renderIt(ok({ resendEnabled: true }))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain('Resend')
  })
})
